import { useState } from 'react';
import { Badge, Card, Input } from '@marketplace/ui';
import { formatPaiseToInr, rupeesToPaise } from '@marketplace/utilities';

export function CommissionRulesPage() {
  const [priceInr, setPriceInr] = useState('1000');
  const [percent, setPercent] = useState('10');

  const parsedPrice = Number(priceInr);
  const parsedPercent = Number(percent);
  const pricePaise = Number.isFinite(parsedPrice) && parsedPrice >= 0 ? rupeesToPaise(parsedPrice) : 0;
  const bps = Number.isFinite(parsedPercent)
    ? Math.min(Math.max(Math.round(parsedPercent * 100), 0), 10000)
    : 0;
  const commissionPaise = Math.floor((pricePaise * bps + 5000) / 10000);
  const netSellerPaise = Math.max(0, pricePaise - commissionPaise);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Commission Rules & Preview</h1>
          <p className="text-sm text-slate-600">
            Configure global, category, or seller commission rules (stored in integer basis points).
          </p>
        </div>
        <Badge tone="info">Preview Calculator</Badge>
      </div>

      <Card className="max-w-xl space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Product Selling Price (₹)"
            type="number"
            min="0"
            value={priceInr}
            onChange={(e) => setPriceInr(e.target.value)}
          />
          <Input
            label="Commission Percentage (%)"
            type="number"
            min="0"
            max="100"
            step="0.5"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
          />
        </div>
        <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Selling Price</p>
            <p className="font-bold text-slate-900">{formatPaiseToInr(pricePaise)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Marketplace Commission</p>
            <p className="font-bold text-indigo-700">{formatPaiseToInr(commissionPaise)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Seller Net (before adj.)</p>
            <p className="font-bold text-emerald-700">{formatPaiseToInr(netSellerPaise)}</p>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          Preview only — does not create financial records or represent actual revenue.
        </p>
      </Card>
    </div>
  );
}
