# Shri Krishna Dental Clinic Management System — User Guide

## 1. Quick Overview
The application opens directly into the **Dashboard**, showing live clinic figures calculated from your local SQLite database:
- Total Registered Patients, Total Treatments, Today's Appointments, Completed & Pending Treatments
- Today's Billing vs Today's Collection, Monthly Billing vs Monthly Collection, Total Outstanding Balance
- Daily & Monthly Collection Charts, Payment Mode Distribution, and Treatment Status Distribution
- Top Bar **Quick Patient Search** (by Name, Mobile Number, or Patient ID) and **Appointment Reminder Bell**

---

## 2. Daily Clinic Workflows

### A. Patients
1. Open **Patients** from the left sidebar and click **Add New Patient**.
2. Enter Patient Name (required) and demographics, mobile number, medical history, and allergies.
3. **Duplicate Prevention:** If the mobile number or identifying details match an existing patient, the system warns you and offers a one-click button to open the existing profile.
4. Click any patient's name to open their **Patient Profile**, which has 7 tabs: *Personal Information*, *Treatments*, *Visits*, *Appointments*, *Bills*, *Payments*, and *Receipts*.

### B. Treatments & Multiple Visits
1. Open **Treatments** and click **New Treatment**.
2. A single patient can have multiple independent treatments (e.g., *Root Canal Treatment*, *Dental Crown*, *Dental Cleaning*).
3. Click the **Visits** pill on any treatment to add Visit 1, Visit 2, Visit 3, etc.
4. Adding or updating a new visit **never overwrites** previous visits.

### C. Appointments & Calendar
1. Open **Appointments** and switch between **Daily**, **Weekly**, and **Monthly** calendar views.
2. When scheduling or rescheduling, automatic **Conflict Detection** warns if the selected doctor or time slot overlaps with an existing scheduled appointment.
3. Rescheduling marks the previous appointment as **Rescheduled** and creates a new linked appointment so appointment history is never lost.

### D. Billing (Per-Treatment Isolation)
1. Open **Billing** (or click **Create Bill** from a treatment row).
2. **Every treatment has its own separate bill.** Previous unpaid balances from other treatments are never merged into a new bill.
3. Enter Treatment Amount and optional Discount (`Final Bill = Treatment Amount - Discount`).
4. Click **Details** on any bill to see all allocated payments, adjustments, and refunds, or to record a separate **Bill Adjustment** (Write-Off, Additional Discount, Correction).

### E. Payments, Split Payments, Advances & Receipts
1. Open **Payments** and select a patient.
2. **Pay Treatment Bill:** Select a bill and enter one or multiple payment splits (e.g., ₹3,000 UPI + ₹2,000 Cash + ₹1,000 Debit Card). Overpayment beyond the bill's outstanding balance is prevented unless you explicitly check *Record excess as Patient Advance*.
3. **Receive Advance Payment:** Use the *Receive Advance Payment* tab to record money paid before a bill exists. Later, click **Allocate to Bill** in the *Patient Advance Ledger* panel to apply available advance to any outstanding bill without double-counting collection.
4. **PDF Receipts:** Every payment automatically creates an immutable receipt linked to its Transaction ID. You can **Print**, **Open PDF**, or **Save PDF As...** anytime from *Payments*, *Payment History*, or the *Patient Profile*.

### F. Daily Treatment Records & Payment History
- **Daily Treatment Records** shows consolidated visits, treatments, billing, paid, and outstanding amounts with filters for date, patient, treatment, doctor, treatment status, and payment status.
- **Payment History** lists every payment transaction, refund, and adjustment with search, filters, receipt viewing/printing, and CSV export.

### G. Reports & Analytics
1. Open **Reports & Analytics** and choose *Daily (Today)*, *This Month*, *This Year*, or any custom date range.
2. **Collection Rule:** Collection totals are always computed by the actual **Payment Date** (not the Bill Date). For example, an October bill paid in November appears in November's collection.
3. Export any report to **PDF**, **Excel (.xlsx)**, **CSV**, or **Print**.

### H. Clinic Expenses
1. Open **Expenses** and click **Add Expense** to record a clinic payment.
2. Select **Maintenance**, **Materials**, **Tools & Equipment**, **Assistant Wages**, **Sweeper Wages**, or **Other**.
3. Enter the date, item or reason, amount, and payment mode. Enter the staff member's name for assistant or sweeper wages; vendor/payee is optional for other categories.
4. Filter the ledger by date, category, or search text. The totals show the matching records. Use **Edit** to correct an entry; changes are recorded in the Audit Trail.

### I. Backup & Restore
1. Open **Backup & Restore**.
2. Click **Save to Clinic Backups** or **Save to Computer / USB Drive...** to create a WAL-safe SQLite backup.
3. To restore, select any `.db` or `.sqlite` backup file. The application verifies SQLite integrity and schema compatibility, automatically creates a safety backup of your current database first, and preserves your original backup file.

### J. Settings
- Edit Clinic Name, Primary Doctor Name, Address, Contact Number, Email, Currency, Date Format (`DD-MM-YYYY`), Receipt Format (`A4`/`A5`), Receipt Header/Footer notes, Clinic Logo, Consulting Doctors, and inspect the Audit Trail.
