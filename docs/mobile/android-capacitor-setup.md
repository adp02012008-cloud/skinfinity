# Skinfinity Android Apps — Capacitor 9 Setup & Testing Guide (Phase 19)

Only the **Buyer (`Sk infinity`)** and **Seller (`Skinfinity Seller`)** apps are converted to Android. The **Admin Portal** remains web-only.

## Generated Projects

| App | Package Name | App ID | Native Directory | Config |
|---|---|---|---|---|
| **Buyer (`Sk infinity`)** | `@marketplace/buyer` | `in.skinfinity.buyer` | `apps/buyer/android` | `apps/buyer/capacitor.config.ts` |
| **Seller (`Skinfinity Seller`)** | `@marketplace/seller` | `in.skinfinity.seller` | `apps/seller/android` | `apps/seller/capacitor.config.ts` |

## Verified Toolchain Versions
- **Capacitor:** `@capacitor/core@9.2.1`, `@capacitor/android@9.2.1`, `@capacitor/cli@9.2.1`
- **Gradle Wrapper:** `9.8.2`
- **Android Gradle Plugin (AGP):** `9.4.1`
- **SDK:** `minSdkVersion = 26`, `compileSdkVersion = 37`, `targetSdkVersion = 37`
- **Java:** OpenJDK `25.0.2` (`C:\Program Files\Android\Android Studio\jbr`)
- **Android SDK:** `C:\Users\adp02\AppData\Local\Android\Sdk`

## Daily Commands

```powershell
# Rebuild web bundle and sync into Android project
pnpm --filter @marketplace/buyer android:sync
pnpm --filter @marketplace/seller android:sync

# Open in Android Studio
pnpm --filter @marketplace/buyer android:open
pnpm --filter @marketplace/seller android:open
```

## Testing on a Physical Android Phone (Recommended, Free)
1. On your Android phone: **Settings → About phone → tap Build number 7 times** to enable Developer options.
2. **Settings → Developer options → enable USB debugging**.
3. Connect via USB cable, tap **Allow USB debugging** on the phone.
4. Verify in PowerShell: `adb devices` (should show your device ID as `device`).
5. Run in Android Studio: open `apps/buyer/android` (or `apps/seller/android`) and click **Run ▶**.

## Security & Budget Notes
- `server.androidScheme: 'https'`, `allowMixedContent: false`, `webContentsDebuggingEnabled: false`.
- **Never commit** Android release signing keystores (`*.jks`, `*.keystore`, `key.properties`). Already ignored in `.gitignore`.
- Total spend remains **₹0** (Google Play Console registration ~₹2,500 is deferred until commercial launch).
- Live payments, refunds, and payouts remain disabled.
