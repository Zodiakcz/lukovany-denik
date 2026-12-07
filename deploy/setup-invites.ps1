<#
.SYNOPSIS
  One-time setup for calendar invitations (CLAUDE.md, "Pozvanky do kalendare"):
  Entra app + secret, Exchange RBAC for Applications scoped to one mailbox, and the five
  values written into .env on the Docker VM.

.DESCRIPTION
  Safe to run again: it reuses the app, the Exchange service principal, the scope and the
  role assignment if they exist. Each run adds a NEW client secret (old ones keep working
  until they expire or you delete them in Entra).

  The secret never appears on screen or on a command line: it goes to the VM over ssh stdin.

  Needs: an account that is Global Admin (or Application Admin + Exchange Admin), and the
  modules Microsoft.Graph.Applications and ExchangeOnlineManagement (offered for install).

.EXAMPLE
  .\deploy\setup-invites.ps1
.EXAMPLE
  .\deploy\setup-invites.ps1 -SkipServer      # only Microsoft 365, print what to put in .env
#>
[CmdletBinding()]
param(
  [string]$Mailbox = 'starosta@lukovany.cz',
  [string]$InviteTo = 'zastupitele@lukovany.cz',
  [string]$AppName = 'Denik Lukovany - pozvanky',
  [int]$SecretYears = 2,
  [string]$SshHost = 'docker',
  [string]$RemoteDir = '/home/zodiak/lukovany-denik',
  [switch]$SkipServer
)

$ErrorActionPreference = 'Stop'
$scopeName = 'Denik Lukovany - ' + $Mailbox
$assignmentName = 'Denik Lukovany - Calendars.ReadWrite'

function Write-Step($text) { Write-Host ''; Write-Host "== $text" -ForegroundColor Cyan }
function Write-Ok($text) { Write-Host "   $text" -ForegroundColor Green }
function Write-Note($text) { Write-Host "   $text" -ForegroundColor Yellow }

function Confirm-Yes($question) {
  $a = Read-Host "$question [y/N]"
  return $a -match '^(y|yes|a|ano)$'
}

function Assert-Module($name) {
  if (Get-Module -ListAvailable -Name $name) { return }
  if (-not (Confirm-Yes "Module $name is missing. Install it for the current user?")) { throw "Module $name is required" }
  Install-Module $name -Scope CurrentUser -Force -AllowClobber
}

# ---------------------------------------------------------------- modules
Write-Step 'Modules'
Assert-Module 'Microsoft.Graph.Authentication'
Assert-Module 'Microsoft.Graph.Applications'
Assert-Module 'ExchangeOnlineManagement'
Import-Module Microsoft.Graph.Applications
Import-Module ExchangeOnlineManagement
Write-Ok 'Microsoft.Graph.Applications, ExchangeOnlineManagement'

# ---------------------------------------------------------------- Entra app
Write-Step 'Entra ID: app registration'
Connect-MgGraph -Scopes 'Application.ReadWrite.All' -NoWelcome
$tenantId = (Get-MgContext).TenantId
Write-Ok "Tenant $tenantId"

$app = Get-MgApplication -Filter "displayName eq '$AppName'" | Select-Object -First 1
if ($app) {
  Write-Ok "Reusing app '$AppName' ($($app.AppId))"
} else {
  # No API permissions on purpose: a tenant-wide Calendars.ReadWrite would open every
  # mailbox. Access comes only from the Exchange role assignment below.
  $app = New-MgApplication -DisplayName $AppName -SignInAudience 'AzureADMyOrg' `
    -Notes 'Calendar invitations from the Lukovany denik. Scoped by Exchange RBAC for Applications to one mailbox.'
  Write-Ok "Created app '$AppName' ($($app.AppId))"
}

$sp = Get-MgServicePrincipal -Filter "appId eq '$($app.AppId)'" | Select-Object -First 1
if (-not $sp) {
  $sp = New-MgServicePrincipal -AppId $app.AppId
  Write-Ok 'Created enterprise app (service principal)'
} else {
  Write-Ok 'Enterprise app exists'
}

$cred = Add-MgApplicationPassword -ApplicationId $app.Id -PasswordCredential @{
  displayName = 'lukovany-denik ' + (Get-Date -Format 'yyyy-MM-dd')
  endDateTime = (Get-Date).AddYears($SecretYears)
}
$secret = $cred.SecretText
Write-Ok "New client secret, valid until $($cred.EndDateTime.ToString('yyyy-MM-dd')) (put that date in your calendar)"

# ---------------------------------------------------------------- Exchange RBAC
Write-Step 'Exchange Online: scope the app to one mailbox'
Connect-ExchangeOnline -ShowBanner:$false

$mbx = Get-EXOMailbox -Identity $Mailbox -ErrorAction SilentlyContinue
if (-not $mbx) { throw "Mailbox $Mailbox not found" }
Write-Ok "Mailbox $Mailbox"

$to = Get-Recipient -Identity $InviteTo -ErrorAction SilentlyContinue
if (-not $to) {
  Write-Note "$InviteTo is not a recipient in this tenant. Invitations to it will bounce."
} else {
  Write-Ok "$InviteTo is a $($to.RecipientTypeDetails)"
  if ($to.RecipientTypeDetails -eq 'GroupMailbox') {
    Write-Note 'It is a Microsoft 365 group: members get the invitation in their own inbox only if'
    Write-Note 'the group sends copies of conversations and events to members (or each member follows it).'
    if (Confirm-Yes "Turn that on for $InviteTo now (all current members get group mail in their inbox)?") {
      Set-UnifiedGroup -Identity $InviteTo -AutoSubscribeNewMembers:$true -AlwaysSubscribeMembersToCalendarEvents:$true
      Get-UnifiedGroupLinks -Identity $InviteTo -LinkType Members | ForEach-Object {
        Add-UnifiedGroupLinks -Identity $InviteTo -LinkType Subscribers -Links $_.PrimarySmtpAddress -ErrorAction SilentlyContinue
      }
      Write-Ok 'Members subscribed'
    }
  }
}

if (-not (Get-ServicePrincipal -Identity $app.AppId -ErrorAction SilentlyContinue)) {
  New-ServicePrincipal -AppId $app.AppId -ObjectId $sp.Id -DisplayName $AppName | Out-Null
  Write-Ok 'Registered the app in Exchange'
} else {
  Write-Ok 'App already registered in Exchange'
}

if (-not (Get-ManagementScope -Identity $scopeName -ErrorAction SilentlyContinue)) {
  New-ManagementScope -Name $scopeName -RecipientRestrictionFilter "PrimarySmtpAddress -eq '$Mailbox'" | Out-Null
  Write-Ok "Created scope '$scopeName'"
} else {
  Write-Ok "Scope '$scopeName' exists"
}

if (-not (Get-ManagementRoleAssignment -Identity $assignmentName -ErrorAction SilentlyContinue)) {
  New-ManagementRoleAssignment -Name $assignmentName -App $app.AppId -Role 'Application Calendars.ReadWrite' `
    -CustomResourceScope $scopeName | Out-Null
  Write-Ok 'Granted Application Calendars.ReadWrite on that scope'
} else {
  Write-Ok 'Role assignment exists'
}

$test = Test-ServicePrincipalAuthorization -Identity $app.AppId -Resource $Mailbox |
  Where-Object { $_.RoleName -eq 'Application Calendars.ReadWrite' }
if ($test -and $test.InScope) {
  Write-Ok "Check: the app can write calendars in $Mailbox"
} else {
  Write-Note "Check did not confirm access to $Mailbox yet. Exchange can take up to 2 hours to apply it."
}
$other = Get-EXOMailbox -ResultSize 5 | Where-Object { $_.PrimarySmtpAddress -ne $Mailbox } | Select-Object -First 1
if ($other) {
  $t2 = Test-ServicePrincipalAuthorization -Identity $app.AppId -Resource $other.PrimarySmtpAddress |
    Where-Object { $_.RoleName -eq 'Application Calendars.ReadWrite' }
  if ($t2 -and $t2.InScope) { Write-Note "WARNING: the app can also reach $($other.PrimarySmtpAddress)!" }
  else { Write-Ok "Check: no access to other mailboxes (tried $($other.PrimarySmtpAddress))" }
}

Disconnect-ExchangeOnline -Confirm:$false | Out-Null
Disconnect-MgGraph | Out-Null

# ---------------------------------------------------------------- secret works?
Write-Step 'Client secret: test sign-in'
$ok = $false
for ($i = 0; $i -lt 12 -and -not $ok; $i++) {
  try {
    Invoke-RestMethod -Method Post -Uri "https://login.microsoftonline.com/$tenantId/oauth2/v2.0/token" -Body @{
      client_id = $app.AppId; client_secret = $secret; grant_type = 'client_credentials'
      scope = 'https://graph.microsoft.com/.default'
    } | Out-Null
    $ok = $true
  } catch { Start-Sleep -Seconds 5 }
}
if ($ok) { Write-Ok 'The app signs in with the new secret' } else { Write-Note 'Sign-in still fails after a minute; a new secret can take a few minutes. Try the app later.' }

# ---------------------------------------------------------------- server .env
$values = [ordered]@{
  GRAPH_TENANT_ID     = $tenantId
  GRAPH_CLIENT_ID     = $app.AppId
  GRAPH_CLIENT_SECRET = $secret
  INVITE_MAILBOX      = $Mailbox
  INVITE_TO           = $InviteTo
}
$lines = ($values.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join "`n"

if ($SkipServer) {
  Write-Step 'Put these into .env on the server (the secret is shown once)'
  Write-Host $lines
  return
}

Write-Step "Server: $SshHost`:$RemoteDir/.env"
# Back up, drop old values of these keys, append the new ones. The values arrive on stdin.
$remote = 'set -e; cd ' + $RemoteDir + '; cp .env .env.bak-$(date +%Y%m%d-%H%M%S); ' +
  'tmp=$(mktemp); tr -d "\r" > "$tmp"; ' +
  'keys=$(cut -d= -f1 "$tmp" | paste -sd"|" -); ' +
  'grep -vE "^($keys)=" .env > .env.new || true; cat "$tmp" >> .env.new; echo >> .env.new; ' +
  'chmod --reference=.env .env.new; mv .env.new .env; rm -f "$tmp"; ' +
  'echo "   written: $(echo $keys | tr "|" " ")"'
$lines | ssh $SshHost $remote
if ($LASTEXITCODE -ne 0) { throw "Writing .env over ssh failed. Run again with -SkipServer and paste the values by hand." }
Write-Ok 'Backed up the old .env next to it'

if (Confirm-Yes 'Restart the app now so it picks up the values?') {
  ssh $SshHost "cd $RemoteDir && docker compose up -d"
  Write-Ok 'Restarted. The invitation panel appears once a termin is chosen.'
} else {
  Write-Note "Later: ssh $SshHost, cd $RemoteDir, docker compose up -d"
}

$secret = $null
Write-Host ''
Write-Ok 'Done.'
