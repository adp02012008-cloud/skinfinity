import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, ErrorMessage, FileUploader, Input } from '@marketplace/ui';
import type { ApiSuccessResponse, AuthSessionResponse, SellerMembershipSummary } from '@marketplace/shared-types';
import { apiClient, appConfig } from '../lib/api';
import { authTransportHeaders, markWebSessionHint, saveNativeRefreshToken } from '../lib/secureAuth';
import { useSellerAuthStore } from '../stores/authStore';

const STEPS = [
  'Account & Store',
  'Business Details',
  'Business Address',
  'Verification Docs',
  'Settlement Info',
  'Delivery Settings',
  'Review & Submit',
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const user = useSellerAuthStore((s) => s.user);
  const accessToken = useSellerAuthStore((s) => s.accessToken);
  const activeSeller = useSellerAuthStore((s) => s.activeSeller);
  const setSession = useSellerAuthStore((s) => s.setSession);

  const [step, setStep] = useState(user && accessToken ? 1 : 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Step 1: Account & Store registration
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [businessType, setBusinessType] = useState('INDIVIDUAL');
  const [acceptTerms, setAcceptTerms] = useState(false);

  // Step 2: Business details (prefilled from account/registration info)
  const [description, setDescription] = useState('');
  const [contactEmail, setContactEmail] = useState(user?.email ?? '');
  const [contactPhone, setContactPhone] = useState(user?.phone ?? '');
  const [showPassword, setShowPassword] = useState(false);

  // Step 3: Business address
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');

  // Step 4: Verification document (fictional staging image only)
  const [uploadedDocName, setUploadedDocName] = useState<string | null>(null);

  // Step 6: Delivery settings
  const [pinList, setPinList] = useState('560001, 400001, 110001');
  const [shippingInr, setShippingInr] = useState('49');
  const [minDays, setMinDays] = useState('3');
  const [maxDays, setMaxDays] = useState('7');

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (fullName.trim().length < 2) return setError('Enter your full name.');
    if (!email.includes('@')) return setError('Enter a valid email address.');
    if (password.length < 15) return setError('Password must be at least 15 characters.');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    if (businessName.trim().length < 2) return setError('Enter your business name.');
    if (storeName.trim().length < 2) return setError('Enter your store display name.');
    if (!acceptTerms) return setError('Please accept the seller terms and conditions.');

    setBusy(true);
    try {
      const res = await apiClient.request<
        ApiSuccessResponse<AuthSessionResponse & { refreshToken?: string; seller?: SellerMembershipSummary }>
      >('/seller/register', {
        method: 'POST',
        headers: authTransportHeaders(),
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim() || undefined,
          password,
          businessName: businessName.trim(),
          storeName: storeName.trim(),
          businessType,
          acceptTerms: true,
        }),
      });
      if (res.data.refreshToken) {
        await saveNativeRefreshToken(res.data.refreshToken);
      } else {
        markWebSessionHint();
      }
      setSession(res.data.user, res.data.accessToken, res.data.seller ?? null);
      if (!contactEmail.trim()) setContactEmail(email.trim().toLowerCase());
      if (!contactPhone.trim() && phone.trim()) setContactPhone(phone.trim());
      setNotice('Seller account created! Contact details have been prefilled for you.');
      setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register seller account.');
    } finally {
      setBusy(false);
    }
  };

  const saveBusinessDetails = async () => {
    if (!accessToken) return setError('Please register or sign in first.');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiClient.patch(
        '/seller/profile',
        {
          description: description.trim() || undefined,
          contactEmail: contactEmail.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
        },
        accessToken,
      );
      setNotice('Business details saved.');
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save business details.');
    } finally {
      setBusy(false);
    }
  };

  const saveBusinessAddress = async () => {
    if (!accessToken) return setError('Please register or sign in first.');
    if (!/^[1-9][0-9]{5}$/.test(pinCode.trim())) {
      return setError('Enter a valid 6-digit Indian PIN code.');
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiClient.patch(
        '/seller/profile',
        {
          businessAddress: {
            line1: line1.trim(),
            city: city.trim(),
            state: stateName.trim(),
            pinCode: pinCode.trim(),
            country: 'IN',
          },
        },
        accessToken,
      );
      setNotice('Business address saved.');
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save business address.');
    } finally {
      setBusy(false);
    }
  };

  const handleDocUpload = async (files: File[]) => {
    const file = files[0];
    if (!file || !accessToken) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', 'SELLER_BUSINESS_DOCUMENT');
      const uploadRes = await fetch(`${appConfig.apiBaseUrl}/files/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      });
      if (!uploadRes.ok) throw new Error('File upload failed. Use JPEG/PNG/PDF under 5 MB.');
      const uploaded = (await uploadRes.json()) as { data?: { id?: string } };
      const fileAssetId = uploaded.data?.id;
      if (fileAssetId) {
        await apiClient.post(
          '/seller/documents',
          {
            documentType: 'BUSINESS_REGISTRATION',
            fileAssetId,
            originalFilename: file.name,
          },
          accessToken,
        );
      }
      setUploadedDocName(file.name);
      setNotice(`Uploaded fictional staging document: ${file.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload document.');
    } finally {
      setBusy(false);
    }
  };

  const saveDeliverySettings = async () => {
    if (!accessToken) return setError('Please register or sign in first.');
    const codes = pinList
      .split(/[\s,]+/)
      .map((p) => p.trim())
      .filter((p) => /^[1-9][0-9]{5}$/.test(p));
    if (codes.length === 0) return setError('Enter at least one valid 6-digit Indian PIN code.');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiClient.post(
        '/seller/serviceability',
        {
          pinCodes: codes,
          shippingChargePaise: Math.max(0, Math.round(Number(shippingInr || 0) * 100)),
          estimatedMinDays: Math.max(0, Number(minDays || 3)),
          estimatedMaxDays: Math.max(1, Number(maxDays || 7)),
          isActive: true,
        },
        accessToken,
      );
      setNotice('Delivery settings saved.');
      setStep(6);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save delivery settings.');
    } finally {
      setBusy(false);
    }
  };

  const submitOnboarding = async () => {
    if (!accessToken) return setError('Please register or sign in first.');
    setBusy(true);
    setError(null);
    try {
      await apiClient.post('/seller/onboarding/submit', {}, accessToken);
      navigate('/verification-pending');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit onboarding application.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Seller Registration &amp; Onboarding</h1>
          <p className="text-sm text-slate-600">
            Step {step + 1} of {STEPS.length}: {STEPS[step]}
          </p>
        </div>
        <Badge tone={user ? 'success' : 'info'}>
          {activeSeller?.verificationStatus ?? (user ? 'SIGNED IN' : 'NEW SELLER')}
        </Badge>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            disabled={idx > 0 && !user}
            onClick={() => setStep(idx)}
            className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 ${
              idx === step ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {idx + 1}. {label}
          </button>
        ))}
      </div>

      {error ? <ErrorMessage message={error} /> : null}
      {notice ? <Card className="border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</Card> : null}

      <Card className="space-y-4">
        {step === 0 ? (
          user ? (
            <div className="space-y-3 text-sm">
              <p className="text-slate-700">
                Signed in as <strong>{user.fullName}</strong> ({user.email}).
              </p>
              <Button onClick={() => setStep(1)}>Continue to Business Details</Button>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                <Input label="Phone Number" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 9876543210" />
              </div>
              <Input label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="relative">
                  <Input label="Password (min 15 chars)" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-8 text-xs font-medium text-indigo-700 hover:underline focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <Input label="Confirm Password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Legal Business Name" value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Demo Traders" required />
                <Input label="Store Display Name" value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Glow Studio" required />
              </div>
              <div>
                <label htmlFor="businessType" className="mb-1 block text-sm font-medium text-slate-700">Business Type</label>
                <select
                  id="businessType"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="INDIVIDUAL">Individual</option>
                  <option value="PROPRIETORSHIP">Proprietorship</option>
                  <option value="PARTNERSHIP">Partnership</option>
                  <option value="LLP">LLP</option>
                  <option value="PRIVATE_LIMITED">Private Limited</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <label className="flex items-start gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-1 rounded border-slate-300" />
                <span>I accept the Skinfinity Seller terms and conditions (non-commercial staging).</span>
              </label>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? 'Creating Seller Account...' : 'Create Seller Account & Continue'}
              </Button>
              <p className="text-center text-sm text-slate-600">
                Already registered? <Link to="/login" className="font-medium text-emerald-700 hover:underline">Sign in</Link>
              </p>
            </form>
          )
        ) : step === 1 ? (
          <div className="space-y-4">
            <Input label="Store Description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Tell customers about your store" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Contact Email" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
              <Input label="Contact Phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
            </div>
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(0)}>Previous</Button>
              <Button onClick={saveBusinessDetails} disabled={busy}>{busy ? 'Saving...' : 'Save & Next'}</Button>
            </div>
          </div>
        ) : step === 2 ? (
          <div className="space-y-4">
            <Input label="Address Line" value={line1} onChange={(e) => setLine1(e.target.value)} required />
            <div className="grid gap-3 sm:grid-cols-3">
              <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} required />
              <Input label="State" value={stateName} onChange={(e) => setStateName(e.target.value)} required />
              <Input label="PIN Code" value={pinCode} onChange={(e) => setPinCode(e.target.value)} maxLength={6} required />
            </div>
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(1)}>Previous</Button>
              <Button onClick={saveBusinessAddress} disabled={busy}>{busy ? 'Saving...' : 'Save & Next'}</Button>
            </div>
          </div>
        ) : step === 3 ? (
          <div className="space-y-4">
            <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <strong>Staging Notice:</strong> Do <strong>not</strong> upload real PAN, GST, Aadhaar, or government ID documents. Use a fictional sample image/document for testing only.
            </Card>
            <FileUploader
              label="Optional Fictional Sample Document (JPEG / PNG / PDF)"
              accept="image/jpeg,image/png,application/pdf"
              maxSizeBytes={5 * 1024 * 1024}
              onFilesSelected={handleDocUpload}
            />
            {uploadedDocName ? <p className="text-xs text-emerald-700">Uploaded: {uploadedDocName}</p> : null}
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(2)}>Previous</Button>
              <Button onClick={() => setStep(4)}>Next</Button>
            </div>
          </div>
        ) : step === 4 ? (
          <div className="space-y-4 text-sm text-slate-600">
            <Card className="border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
              <strong>Staging Mode:</strong> Live bank account collection and real payouts are disabled during non-commercial testing. No real bank or UPI details are collected here.
            </Card>
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(3)}>Previous</Button>
              <Button onClick={() => setStep(5)}>Continue</Button>
            </div>
          </div>
        ) : step === 5 ? (
          <div className="space-y-4">
            <Input label="Serviceable PIN Codes (comma-separated)" value={pinList} onChange={(e) => setPinList(e.target.value)} />
            <div className="grid gap-3 sm:grid-cols-3">
              <Input label="Shipping Charge (₹)" type="number" min="0" value={shippingInr} onChange={(e) => setShippingInr(e.target.value)} />
              <Input label="Min Days" type="number" min="0" value={minDays} onChange={(e) => setMinDays(e.target.value)} />
              <Input label="Max Days" type="number" min="1" value={maxDays} onChange={(e) => setMaxDays(e.target.value)} />
            </div>
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(4)}>Previous</Button>
              <Button onClick={saveDeliverySettings} disabled={busy}>{busy ? 'Saving...' : 'Save & Next'}</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">
              Ready to submit <strong>{storeName || activeSeller?.storeName || 'your store'}</strong> for administrator review.
            </p>
            <p className="text-xs text-slate-500">
              After submission, your store status will change to <strong>SUBMITTED</strong> until approved by an administrator.
            </p>
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(5)}>Previous</Button>
              <Button onClick={submitOnboarding} disabled={busy}>
                {busy ? 'Submitting...' : 'Submit for Approval'}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
