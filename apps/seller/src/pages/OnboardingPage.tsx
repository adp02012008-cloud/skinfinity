import { useState } from 'react';
import { Badge, Button, Card, FileUploader, Input } from '@marketplace/ui';

const STEPS = [
  'Account Info',
  'Business Details',
  'Business Address',
  'Verification Docs',
  'Store Branding',
  'Delivery Settings',
  'Review & Submit',
];

export function OnboardingPage() {
  const [step, setStep] = useState(0);
  const [selectedDocName, setSelectedDocName] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [city, setCity] = useState('');
  const [pinCode, setPinCode] = useState('');

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Seller Onboarding</h1>
          <p className="text-sm text-slate-600">
            Step {step + 1} of {STEPS.length}: {STEPS[step]}
          </p>
        </div>
        <Badge tone="info">DRAFT</Badge>
      </div>

      <div className="flex gap-1 overflow-x-auto pb-1">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
              idx === step ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {idx + 1}. {label}
          </button>
        ))}
      </div>

      <Card className="space-y-4">
        {step === 1 ? (
          <>
            <Input
              label="Legal Business Name"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Example Traders Pvt Ltd"
            />
            <Input
              label="Store Display Name"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="Glow Studio India"
            />
          </>
        ) : step === 2 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label="PIN Code" value={pinCode} onChange={(e) => setPinCode(e.target.value)} maxLength={6} />
          </div>
        ) : step === 3 ? (
          <div className="space-y-3">
            <FileUploader
              label="Upload Verification Document (PDF / JPEG / PNG)"
              accept="application/pdf,image/jpeg,image/png"
              maxSizeBytes={5 * 1024 * 1024}
              onFilesSelected={(files) => setSelectedDocName(files[0]?.name ?? null)}
            />
            {selectedDocName ? (
              <p className="text-xs text-emerald-700">Selected: {selectedDocName}</p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            Configure <strong>{STEPS[step]}</strong> here. Connect MongoDB Atlas (`MONGODB_URI`) to save progress via{' '}
            <code>PATCH /api/v1/seller/profile</code> and submit via <code>POST /api/v1/seller/onboarding/submit</code>.
          </p>
        )}

        <div className="flex justify-between pt-2">
          <Button variant="outline" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
            Previous
          </Button>
          <Button onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}>
            {step === STEPS.length - 1 ? 'Done' : 'Next'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
