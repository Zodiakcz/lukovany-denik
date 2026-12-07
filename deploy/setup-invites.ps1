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

# ---------------------------------------------------------------- Exchange RBAC
Write-Step 'Exchange Online: scope the app to one mailbox'
Connect-ExchangeOnline -ShowBanner:$false

$mbx = Get-EXOMailbox -Identity $Mailbox -ErrorAction SilentlyContinue
if (-not $mbx) { throw "Mailbox $Mailbox not found" }
Write-Ok "Mailbox $Mailbox"

# A small tenant starts "dehydrated": no custom scopes or role assignments until this is run
# once. It changes nothing else, but can take up to an hour to take effect.
if ((Get-OrganizationConfig).IsDehydrated) {
  Write-Note 'This tenant has never been customised in Exchange (it is "dehydrated").'
  Write-Note 'Custom roles need Enable-OrganizationCustomization once; it changes nothing else.'
  if (-not (Confirm-Yes 'Run Enable-OrganizationCustomization now?')) { throw 'Cannot scope the app without it' }
  Enable-OrganizationCustomization -ErrorAction Stop
  Write-Ok 'Organization customization enabled (it may take a while to apply)'
}

$to = Get-Recipient -Identity $InviteTo -ErrorAction SilentlyContinue
if (-not $to) {
  Write-Note "$InviteTo is not a recipient in this tenant. Invitations to it will bounce."
} else {
  Write-Ok "$InviteTo is a $($to.RecipientTypeDetails)"
  if ($to.RecipientTypeDetails -eq 'GroupMailbox') {
    Write-Note 'It is a Microsoft 365 group: members get the invitation in their own inbox only if'
    Write-Note 'the group sends copies of conversations and events to members (or each member follows it).'
    if (Confirm-Yes "Turn that on for $InviteTo now (all current members get group mail in their inbox)?") {
      Set-UnifiedGroup -Identity $InviteTo -AutoSubscribeNewMembers:$true -AlwaysSubscribeMembersToCalendarEvents:$true -ErrorAction Stop
      Get-UnifiedGroupLinks -Identity $InviteTo -LinkType Members | ForEach-Object {
        Add-UnifiedGroupLinks -Identity $InviteTo -LinkType Subscribers -Links $_.PrimarySmtpAddress -ErrorAction SilentlyContinue
      }
      Write-Ok 'Members subscribed'
    }
  }
}

if (-not (Get-ServicePrincipal -Identity $app.AppId -ErrorAction SilentlyContinue)) {
  New-ServicePrincipal -AppId $app.AppId -ObjectId $sp.Id -DisplayName $AppName -ErrorAction Stop | Out-Null
  Write-Ok 'Registered the app in Exchange'
} else {
  Write-Ok 'App already registered in Exchange'
}

# Right after Enable-OrganizationCustomization these can still be refused: stop before any
# secret is made, so a re-run later starts clean.
function Invoke-Exchange([scriptblock]$Action) {
  try { & $Action }
  catch {
    # Both mean the tenant is still being set up after Enable-OrganizationCustomization (the
    # Organization Management role group gets its delegating rights for the Application roles
    # only then), or this session signed in before that.
    if ("$_" -match 'Enable-OrganizationCustomization|delegating role assignment') {
      Disconnect-ExchangeOnline -Confirm:$false | Out-Null
      throw ('Exchange has not finished setting up the organization customization yet. Wait 30-60 minutes, ' +
        'open a NEW PowerShell window and run this script again; it continues where it stopped. ' +
        'If it keeps failing, your account must be in the Organization Management role group (Global Admin is).')
    }
    throw
  }
}

if (-not (Get-ManagementScope -Identity $scopeName -ErrorAction SilentlyContinue)) {
  Invoke-Exchange { New-ManagementScope -Name $scopeName -RecipientRestrictionFilter "PrimarySmtpAddress -eq '$Mailbox'" -ErrorAction Stop | Out-Null }
  Write-Ok "Created scope '$scopeName'"
} else {
  Write-Ok "Scope '$scopeName' exists"
}

if (-not (Get-ManagementRoleAssignment -Identity $assignmentName -ErrorAction SilentlyContinue)) {
  Invoke-Exchange {
    New-ManagementRoleAssignment -Name $assignmentName -App $app.AppId -Role 'Application Calendars.ReadWrite' `
      -CustomResourceScope $scopeName -ErrorAction Stop | Out-Null
  }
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

# ---------------------------------------------------------------- secret
Write-Step 'Client secret'
$cred = Add-MgApplicationPassword -ApplicationId $app.Id -PasswordCredential @{
  displayName = 'lukovany-denik ' + (Get-Date -Format 'yyyy-MM-dd HH:mm')
  endDateTime = (Get-Date).AddYears($SecretYears)
}
$secret = $cred.SecretText
Write-Ok "New client secret, valid until $($cred.EndDateTime.ToString('yyyy-MM-dd')) (put that date in your calendar)"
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
  Disconnect-MgGraph | Out-Null
  return
}

Write-Step "Server: $SshHost`:$RemoteDir/.env"
# The whole script, values included, goes over ssh stdin: nothing secret on a command line, and
# Windows PowerShell 5.1 cannot mangle the quotes of a command argument. Back up, drop the old
# values of these keys, append the new ones.
$remote = @'
set -e
cd '__DIR__'
cp .env ".env.bak-$(date +%Y%m%d-%H%M%S)"
tmp=$(mktemp)
cat > "$tmp" <<'DENIK_VALUES'
__VALUES__
DENIK_VALUES
keys=$(cut -d= -f1 "$tmp" | paste -sd'|' -)
grep -vE "^($keys)=" .env > .env.new || true
cat "$tmp" >> .env.new
chmod --reference=.env .env.new
mv .env.new .env
rm -f "$tmp"
echo "   written: $(echo "$keys" | tr '|' ' ')"
'@
$remote = $remote.Replace('__DIR__', $RemoteDir).Replace('__VALUES__', $lines).Replace("`r", '')
# ASCII: no byte-order mark in front of "set -e". tr drops one anyway (its bytes never occur in
# this ASCII text), and the CRs.
$OutputEncoding = [System.Text.Encoding]::ASCII
$remote | ssh $SshHost "tr -d '\015\357\273\277' | bash -s"
if ($LASTEXITCODE -ne 0) { throw "Writing .env over ssh failed. Run again with -SkipServer and paste the values by hand." }
Write-Ok 'Backed up the old .env next to it'

# Secrets from earlier runs (including ones a failed run never delivered) are no longer needed
# once the server has the new one.
$old = (Get-MgApplication -ApplicationId $app.Id).PasswordCredentials |
  Where-Object { $_.KeyId -ne $cred.KeyId -and $_.DisplayName -like 'lukovany-denik*' }
if ($old -and (Confirm-Yes "Delete $(@($old).Count) older secret(s) of this app? The server now uses the new one.")) {
  $old | ForEach-Object { Remove-MgApplicationPassword -ApplicationId $app.Id -KeyId $_.KeyId }
  Write-Ok 'Older secrets deleted'
}
Disconnect-MgGraph | Out-Null

if (Confirm-Yes 'Restart the app now so it picks up the values?') {
  ssh $SshHost "cd $RemoteDir && docker compose up -d"
  Write-Ok 'Restarted. The invitation panel appears once a termin is chosen.'
} else {
  Write-Note "Later: ssh $SshHost, cd $RemoteDir, docker compose up -d"
}

$secret = $null
Write-Host ''
Write-Ok 'Done.'
