import { Invoice, PurchaseOrder, ReconciliationResult, Discrepancy } from './types';

export interface ReconciliationOptions {
  priceToleranceDollar?: number;
  allowPartialQuantity?: boolean;
}

export function reconcileInvoiceWithPO(
  invoice: Invoice,
  purchaseOrders: PurchaseOrder[],
  options: ReconciliationOptions = { priceToleranceDollar: 0.05, allowPartialQuantity: false }
): ReconciliationResult {
  const discrepancies: Discrepancy[] = [];
  const tolerance = options.priceToleranceDollar ?? 0.05;

  // 1a. Line-item math validation
  invoice.line_items.forEach((item, idx) => {
    const expectedLineTotal = Number((item.quantity * item.unit_price).toFixed(2));
    if (Math.abs(expectedLineTotal - item.total_price) > 0.05) {
      discrepancies.push({
        id: `line-math-${idx}`,
        type: 'MATH_ERROR',
        severity: 'BLOCKING',
        message: `Line ${idx + 1} ("${item.description}"): Qty (${item.quantity}) × Unit Price ($${item.unit_price.toFixed(2)}) = $${expectedLineTotal.toFixed(2)}, but line total shows $${item.total_price.toFixed(2)}.`,
        expected: `$${expectedLineTotal.toFixed(2)}`,
        actual: `$${item.total_price.toFixed(2)}`,
        line_index: idx
      });
    }
  });

  // 1b. Subtotal vs sum of line items
  const lineItemsSum = Number(
    invoice.line_items.reduce((sum, item) => sum + item.total_price, 0).toFixed(2)
  );
  if (Math.abs(lineItemsSum - invoice.subtotal) > 0.05) {
    discrepancies.push({
      id: 'subtotal-math-error',
      type: 'MATH_ERROR',
      severity: 'BLOCKING',
      message: `Invoice subtotal ($${invoice.subtotal.toFixed(2)}) does not match sum of line items ($${lineItemsSum.toFixed(2)}).`,
      expected: `$${lineItemsSum.toFixed(2)}`,
      actual: `$${invoice.subtotal.toFixed(2)}`
    });
  }

  // 1c. Grand total validation
  const calculatedTotal = Number(
    (invoice.subtotal + invoice.tax_amount + invoice.shipping_amount).toFixed(2)
  );
  const mathDiff = Math.abs(calculatedTotal - invoice.total_amount);
  if (mathDiff > 0.05) {
    discrepancies.push({
      id: 'total-math-error',
      type: 'MATH_ERROR',
      severity: 'BLOCKING',
      message: `Invoice math does not balance. Subtotal ($${invoice.subtotal.toFixed(2)}) + Tax ($${invoice.tax_amount.toFixed(2)}) + Shipping ($${invoice.shipping_amount.toFixed(2)}) = $${calculatedTotal.toFixed(2)}, but total billed is $${invoice.total_amount.toFixed(2)}.`,
      expected: `$${calculatedTotal.toFixed(2)}`,
      actual: `$${invoice.total_amount.toFixed(2)}`
    });
  }

  // 2. Locate associated PO
  if (!invoice.po_number || !invoice.po_number.trim()) {
    discrepancies.push({
      id: 'no-po',
      type: 'PO_NOT_FOUND',
      severity: 'BLOCKING',
      message: 'No Purchase Order reference found on this invoice.'
    });
    return {
      status: 'FLAGGED',
      discrepancies,
      total_variance: invoice.total_amount
    };
  }

  const normalizedInvPo = invoice.po_number.trim().toLowerCase();
  const matchedPO = purchaseOrders.find(
    po => po.po_number.trim().toLowerCase() === normalizedInvPo
  );

  if (!matchedPO) {
    discrepancies.push({
      id: 'po-missing',
      type: 'PO_NOT_FOUND',
      severity: 'BLOCKING',
      message: `Purchase Order "${invoice.po_number}" was not found in active PO Vault.`,
      actual: invoice.po_number
    });
    return {
      status: 'FLAGGED',
      discrepancies,
      total_variance: invoice.total_amount
    };
  }

  if (matchedPO.status === 'CANCELLED') {
    discrepancies.push({
      id: 'po-cancelled',
      type: 'PO_NOT_FOUND',
      severity: 'BLOCKING',
      message: `Purchase Order "${matchedPO.po_number}" is CANCELLED and cannot be billed against.`,
      expected: 'OPEN',
      actual: matchedPO.status
    });
  }

  // 3. Line-by-line reconciliation
  invoice.line_items.forEach((invItem, idx) => {
    // Attempt match by SKU first, then by normalized description
    const poItem = matchedPO.items.find(poItm => {
      if (invItem.sku && poItm.sku) {
        return invItem.sku.trim().toLowerCase() === poItm.sku.trim().toLowerCase();
      }
      const invDesc = invItem.description.trim().toLowerCase();
      const poDesc = poItm.description.trim().toLowerCase();
      return invDesc.length > 0 && (poDesc.includes(invDesc) || invDesc.includes(poDesc));
    });

    if (!poItem) {
      discrepancies.push({
        id: `unknown-item-${idx}`,
        type: 'UNKNOWN_ITEM',
        severity: 'BLOCKING',
        message: `Line ${idx + 1} ("${invItem.description}") was not authorized on PO ${matchedPO.po_number}.`,
        line_index: idx,
        actual: `$${invItem.total_price.toFixed(2)}`
      });
      return;
    }

    // Check Unit Price
    const priceDiff = invItem.unit_price - poItem.unit_price;
    if (priceDiff > tolerance) {
      discrepancies.push({
        id: `price-high-${idx}`,
        type: 'PRICE_MISMATCH',
        severity: 'BLOCKING',
        message: `Line ${idx + 1} ("${invItem.description}"): Unit price billed at $${invItem.unit_price.toFixed(2)}, expected $${poItem.unit_price.toFixed(2)}.`,
        expected: `$${poItem.unit_price.toFixed(2)}`,
        actual: `$${invItem.unit_price.toFixed(2)}`,
        line_index: idx,
        po_item: poItem
      });
    }

    // Check Quantity
    if (invItem.quantity > poItem.quantity) {
      discrepancies.push({
        id: `qty-over-${idx}`,
        type: 'QUANTITY_MISMATCH',
        severity: 'BLOCKING',
        message: `Line ${idx + 1} ("${invItem.description}"): Billed quantity ${invItem.quantity} exceeds approved PO quantity ${poItem.quantity}.`,
        expected: poItem.quantity,
        actual: invItem.quantity,
        line_index: idx,
        po_item: poItem
      });
    } else if (invItem.quantity < poItem.quantity && !options.allowPartialQuantity) {
      discrepancies.push({
        id: `qty-partial-${idx}`,
        type: 'QUANTITY_MISMATCH',
        severity: 'WARNING',
        message: `Line ${idx + 1} ("${invItem.description}"): Partial shipment detected (${invItem.quantity} of ${poItem.quantity} items billed).`,
        expected: poItem.quantity,
        actual: invItem.quantity,
        line_index: idx,
        po_item: poItem
      });
    }
  });

  const totalVariance = Math.abs(invoice.total_amount - matchedPO.total_amount);
  const hasBlockingIssues = discrepancies.some(d => d.severity === 'BLOCKING');

  return {
    status: hasBlockingIssues ? 'FLAGGED' : 'AUTO_APPROVED',
    discrepancies,
    total_variance: totalVariance,
    matched_po: matchedPO
  };
}
