import { NextRequest, NextResponse } from 'next/server';
import { ExtractedInvoiceSchema } from '@/lib/schema';
import { parseInvoiceText } from '@/lib/invoiceParser';
import { extractTextFromPdfBuffer } from '@/lib/pdfTextExtractor';

const GEMINI_SYSTEM_PROMPT = `You are a financial document extraction engine.
Extract the invoice into strict JSON matching this structure:
{
  "invoice_number": "string",
  "vendor_name": "string",
  "invoice_date": "YYYY-MM-DD",
  "due_date": "YYYY-MM-DD or null",
  "po_number": "string or null",
  "currency": "USD",
  "subtotal": number,
  "tax_amount": number,
  "shipping_amount": number,
  "total_amount": number,
  "line_items": [
    {
      "sku": "string or null",
      "description": "string",
      "quantity": number,
      "unit_price": number,
      "total_price": number
    }
  ]
}
Return ONLY valid JSON with no markdown fencing. Preserve exact billed numbers as printed on the invoice—do not correct math errors.`;

async function extractWithGemini(
  apiKey: string,
  parts: Array<Record<string, unknown>>
) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: GEMINI_SYSTEM_PROMPT }, ...parts] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API request failed (${res.status}): ${errText.slice(0, 240)}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini API returned an empty response.');
  }

  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const json = JSON.parse(cleaned);
  return ExtractedInvoiceSchema.parse(json);
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const rawText = formData.get('rawText') as string | null;
    const clientApiKey = req.headers.get('x-gemini-api-key')?.trim();
    const apiKey = clientApiKey || process.env.GEMINI_API_KEY?.trim();

    if (!file && (!rawText || !rawText.trim())) {
      return NextResponse.json(
        { error: 'Please provide an invoice file (PDF, image, JSON, TXT, CSV) or raw invoice text.' },
        { status: 400 }
      );
    }

    // Mode 1: Raw pasted invoice text
    if (!file && rawText) {
      if (apiKey && !rawText.trim().startsWith('{')) {
        try {
          const extracted = await extractWithGemini(apiKey, [{ text: rawText }]);
          return NextResponse.json({ invoice: extracted, source: 'gemini_ai' });
        } catch {
          // Fall back cleanly to deterministic parser if Gemini fails or quota hit
        }
      }

      const extracted = parseInvoiceText(rawText, 'pasted_invoice.txt');
      return NextResponse.json({ invoice: extracted, source: 'local_parser' });
    }

    if (!file) {
      return NextResponse.json({ error: 'No file received.' }, { status: 400 });
    }

    const fileName = file.name || 'invoice';
    const mimeType = file.type || 'application/octet-stream';
    const lowerName = fileName.toLowerCase();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Mode 2: JSON / TXT / CSV files (deterministic first)
    if (
      lowerName.endsWith('.json') ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.csv') ||
      mimeType.startsWith('text/') ||
      mimeType === 'application/json'
    ) {
      const textContent = buffer.toString('utf-8');
      if (apiKey && !lowerName.endsWith('.json')) {
        try {
          const extracted = await extractWithGemini(apiKey, [{ text: textContent }]);
          return NextResponse.json({ invoice: extracted, source: 'gemini_ai' });
        } catch {
          // Fallback to local parser
        }
      }

      const extracted = parseInvoiceText(textContent, fileName);
      return NextResponse.json({ invoice: extracted, source: 'local_parser' });
    }

    // Mode 3: PDF files
    if (lowerName.endsWith('.pdf') || mimeType === 'application/pdf') {
      if (apiKey) {
        const extracted = await extractWithGemini(apiKey, [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: buffer.toString('base64'),
            },
          },
        ]);
        return NextResponse.json({ invoice: extracted, source: 'gemini_ai' });
      }

      // Zero-API-Key fallback: extract selectable text from PDF stream
      const pdfText = extractTextFromPdfBuffer(buffer);
      if (!pdfText) {
        return NextResponse.json(
          {
            error:
              'This PDF appears to be a scanned image or uses unsupported font encoding without a Gemini API key. Add a Gemini API key in Settings for multimodal PDF OCR, or open it in manual mode.',
            requiresAiOrManual: true,
          },
          { status: 422 }
        );
      }

      const extracted = parseInvoiceText(pdfText, fileName);
      return NextResponse.json({ invoice: extracted, source: 'local_parser', extractedText: pdfText });
    }

    // Mode 4: Images (PNG/JPG/WebP)
    if (mimeType.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(lowerName)) {
      if (!apiKey) {
        return NextResponse.json(
          {
            error:
              'Image OCR requires a Gemini API key (configured in .env.local or Settings). You can still open this image in the Reconciliation Studio to enter line items side-by-side.',
            requiresAiOrManual: true,
          },
          { status: 422 }
        );
      }

      const extracted = await extractWithGemini(apiKey, [
        {
          inlineData: {
            mimeType: mimeType.startsWith('image/') ? mimeType : 'image/png',
            data: buffer.toString('base64'),
          },
        },
      ]);
      return NextResponse.json({ invoice: extracted, source: 'gemini_ai' });
    }

    return NextResponse.json(
      { error: `Unsupported file type "${mimeType || fileName}". Supported: PDF, PNG, JPG, JSON, TXT, CSV.` },
      { status: 400 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to extract invoice data.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
