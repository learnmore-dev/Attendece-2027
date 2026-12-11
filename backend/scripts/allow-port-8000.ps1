# Run PowerShell as Administrator, then:
#   Set-ExecutionPolicy -Scope Process Bypass -Force
#   & "c:\Users\altaf\Desktop\attendence\backend\scripts\allow-port-8000.ps1"

$ruleName = 'SmartAttend Django 8000'
$existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
if ($existing) {
  Write-Host "Firewall rule already exists: $ruleName"
} else {
  New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow | Out-Null
  Write-Host "Added inbound firewall rule for TCP port 8000"
}
Write-Host "Phone test: open http://192.168.1.19:8000/api/health/ in mobile browser (same Wi-Fi)."