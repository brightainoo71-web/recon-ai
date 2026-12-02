import zlib from 'zlib';

function decodePdfLiteralStrings(content: string): string[] {
  const lines: string[] = [];
  // Match text showing operators: (...) Tj and [...] TJ
  const tjMatches = content.match(/\((?:\\.|[^\\()])*\)\s*Tj|\[(?:[^\[\]]*)\]\s*TJ/g);
  if (!tjMatches) return lines;

  for (const token of tjMatches) {
    if (token.endsWith('Tj')) {
      const inner = token.slice(1, token.lastIndexOf(')'));
      lines.push(unescapePdfString(inner));
    } else {
      // TJ array: collect all (...) pieces
      const parts: string[] = [];
      const partRegex = /\((?:\\.|[^\\()])*\)/g;
      let m: RegExpExecArray | null;
      while ((m = partRegex.exec(token)) !== null) {
        parts.push(unescapePdfString(m[0].slice(1, -1)));
      }
      if (parts.length > 0) {
        lines.push(parts.join(''));
      }
    }
  }
  return lines;
}

function unescapePdfString(str: string): string {
  return str
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

/**
 * Extracts text from uncompressed or FlateDecode-compressed PDF streams
 * using Node's built-in zlib without native dependencies.
 */
export function extractTextFromPdfBuffer(buffer: Buffer): string {
  const raw = buffer.toString('latin1');
  const extractedChunks: string[] = [];

  // 1. Scan all stream ... endstream blocks
  const streamRegex = /<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\n?endstream/g;
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(raw)) !== null) {
    const dict = match[1];
    const streamBody = match[2];

    let decoded = streamBody;
    if (/\/FlateDecode/i.test(dict)) {
      try {
        const compressedBytes = Buffer.from(streamBody, 'latin1');
        decoded = zlib.inflateSync(compressedBytes).toString('latin1');
      } catch {
        // Skip malformed or encrypted compressed stream
        continue;
      }
    }

    const strings = decodePdfLiteralStrings(decoded);
    if (strings.length > 0) {
      extractedChunks.push(strings.join('\n'));
    }
  }

  // Fallback: scan entire raw text if no stream blocks matched
  if (extractedChunks.length === 0) {
    const direct = decodePdfLiteralStrings(raw);
    if (direct.length > 0) {
      extractedChunks.push(direct.join('\n'));
    }
  }

  return extractedChunks.join('\n').trim();
}
