; Custom NSIS script for Shri Krishna Dental Clinic Management System
; Ensures clinic data in %LOCALAPPDATA%\DentalClinic is ALWAYS preserved during updates/reinstalls,
; and during uninstall only removes clinic data if the user explicitly opts in via confirmation.

!macro customUnInstall
  MessageBox MB_YESNO|MB_ICONQUESTION "Do you want to keep your Shri Krishna Dental Clinic database, receipts, and backups in $LOCALAPPDATA\DentalClinic?$\r$\n$\r$\nClick YES to preserve all clinic records (Recommended).$\r$\nClick NO only if you want to permanently delete all clinic data." /SD IDYES IDYES keep_clinic_data
    RMDir /r "$LOCALAPPDATA\DentalClinic"
  keep_clinic_data:
!macroend
