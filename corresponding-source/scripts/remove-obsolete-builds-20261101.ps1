$ErrorActionPreference='Stop'
$workspaceRoot=(Resolve-Path -LiteralPath $PSScriptRoot).ProviderPath | Split-Path -Parent
$workspaceRoot=[IO.Path]::GetFullPath($workspaceRoot).TrimEnd('\')
$planPath=Join-Path $workspaceRoot 'docs\verification\cleanup-20261101\deletion-plan.json'
$plan=Get-Content -LiteralPath $planPath -Raw | ConvertFrom-Json
if(-not $workspaceRoot.Equals($plan.root,[StringComparison]::OrdinalIgnoreCase)){throw 'Plan root does not match this workspace.'}
$allowedDist=@('a14-beta1','a14-pomodoro','A14-Pomodoro-Beta-2-20261101','A14-Pomodoro-Beta-2-BlackWhite-20261101','a14-qa','appearance-20261101','appearance-orbs-qa-20261101','appearance-preview-20261101','appearance-qa-20261101','black-white-qa-20261101','chrome-picker-qa-20261101','development')
$latestPath=Join-Path $workspaceRoot $plan.latestInstaller.path
if((Get-FileHash -LiteralPath $latestPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $plan.latestInstaller.sha256){throw 'Latest installer hash changed; cleanup refused.'}
$driveBefore=(Get-PSDrive -Name A).Free
$deleted=@();$failed=@()
foreach($candidate in $plan.candidates){
 try{
  $relative=$candidate.path.Replace('\','/')
  $allowed=($relative -match '^dist/([^/]+)$' -and $allowedDist -contains $Matches[1]) -or $relative -match '^out/qa-temp/installer-payload-[0-9]+$' -or $relative -eq 'publication-local/beta2-20261027/repository/corresponding-source/out'
  if(-not $allowed){throw 'Path is not in the bounded generated-output allowlist.'}
  $target=[IO.Path]::GetFullPath((Join-Path $workspaceRoot $relative))
  if(-not $target.StartsWith($workspaceRoot+'\',[StringComparison]::OrdinalIgnoreCase) -or -not $target.Equals($candidate.absolute,[StringComparison]::OrdinalIgnoreCase)){throw 'Resolved absolute target is outside the workspace or differs from the inventory.'}
  if($latestPath.StartsWith($target+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Target contains the latest installer.'}
  if(-not(Test-Path -LiteralPath $target)){throw 'Target is no longer present.'}
  $resolved=(Resolve-Path -LiteralPath $target).ProviderPath
  if(-not $resolved.Equals($target,[StringComparison]::OrdinalIgnoreCase)){throw 'Resolved target differs from its expected absolute path.'}
  # One PowerShell workflow end-to-end. Reject reparse points before recursive deletion.
  $pending=New-Object 'Collections.Generic.Stack[string]';$pending.Push($target)
  while($pending.Count -gt 0){
   $folder=$pending.Pop();$item=Get-Item -LiteralPath $folder -Force
   if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'Reparse point encountered; target retained.'}
   foreach($child in Get-ChildItem -LiteralPath $folder -Force){
    if(($child.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'Reparse descendant encountered; target retained.'}
    if($child.PSIsContainer){$pending.Push($child.FullName)}
   }
  }
  Remove-Item -LiteralPath $target -Recurse -Force
  if(Test-Path -LiteralPath $target){throw 'Target still exists after removal.'}
  $deleted+=[ordered]@{path=$relative;logicalBytes=$candidate.bytes;files=$candidate.files}
 }catch{$failed+=[ordered]@{path=$candidate.path;error=$_.Exception.Message}}
}
if((Get-FileHash -LiteralPath $latestPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $plan.latestInstaller.sha256){throw 'Final latest-installer preservation check failed.'}
$total=($deleted|ForEach-Object {$_.logicalBytes}|Measure-Object -Sum).Sum
$result=[ordered]@{date='2026-11-01';scope=$plan.scope;deleted=$deleted;failed=$failed;logicalBytesRemoved=$total;logicalGiBRemoved=[Math]::Round($total/1GB,2);driveFreeBefore=$driveBefore;driveFreeAfter=(Get-PSDrive -Name A).Free;latestInstaller=$plan.latestInstaller;latestInstallerHashPreserved=$true;retained=$plan.retained}
$result|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $workspaceRoot 'docs\verification\cleanup-20261101\result.json') -Encoding UTF8
Write-Output ('Removed '+$deleted.Count+' obsolete output folders; '+[Math]::Round($total/1GB,2)+' GiB logical files. Latest installer hash preserved.')
if($failed.Count){$failed|ConvertTo-Json;exit 1}
