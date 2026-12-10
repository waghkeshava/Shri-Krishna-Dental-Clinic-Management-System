# Shri Krishna Dental Clinic Management System

Offline Windows 11 64-bit Desktop Application for **Shri Krishna Dental Clinic** (**Dr. Shanand Suresh Wagh**).

## System Requirements
- **Operating System:** Windows 11 (64-bit) or Windows 10 (64-bit)
- **Internet:** Not required for normal daily clinic operations (100% offline)
- **Prerequisites:** None. All dependencies (Electron runtime, SQLite engine, PDF generator, Excel exporter) are bundled into the installer. No separate Node.js, Python, or database installation is required.

## Installation Instructions
1. Locate the Windows installer: `release/ShriKrishnaDentalClinic-Setup.exe`.
2. Double-click `ShriKrishnaDentalClinic-Setup.exe`.
3. Follow the setup wizard prompts (you may keep the default installation folder or choose a custom path).
4. Setup automatically creates:
   - Desktop shortcut: **Shri Krishna Dental Clinic**
   - Start Menu shortcut: **Shri Krishna Dental Clinic**
5. Launch the application directly into the Dashboard (no login screen required).

## Clinic Data & Database Storage Location
Your live clinic data is **never** stored inside the application installation folder. It is stored safely in:

`%LOCALAPPDATA%\DentalClinic\`
- `database\dentalclinic.db` — Live SQLite database (WAL mode with foreign key constraints)
- `backups\` — Automatic pre-restore safety backups and manual backups
- `receipts\` — Generated PDF payment receipts
- `exports\` — Exported PDF, Excel (`.xlsx`), and CSV reports
- `logs\` — Application and error logs
- `assets\` — Uploaded clinic logo image

### Updates, Reinstallation & Uninstallation
- **Updating or Reinstalling:** Installing a newer version or reinstalling **preserves** all existing records in `%LOCALAPPDATA%\DentalClinic\`.
- **Uninstalling:** During uninstallation, the uninstaller asks whether to keep your clinic database, receipts, and backups (**Yes** is the recommended default). Your clinic data is never silently deleted.

## Developer Commands (Source Build)
- Install dependencies: `npm install`
- Type-check: `npm run typecheck`
- Run automated tests: `npm test`
- Build production bundles: `npm run build`
- Build Windows NSIS installer: `npm run dist`
