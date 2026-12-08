param([Parameter(Mandatory = $true)][string]$InputPath)

[xml]$report = Get-Content -LiteralPath $InputPath
$ownAssemblies = @('LudenWebAPI', 'Application', 'Infrastructure', 'Entities')
$totals = [ordered]@{ linesCovered = 0; linesValid = 0; branchesCovered = 0; branchesValid = 0 }
$packages = @()
foreach ($package in $report.coverage.packages.package) {
    if ($package.name -notin $ownAssemblies) { continue }
    $part = [ordered]@{ name = $package.name; linesCovered = 0; linesValid = 0; branchesCovered = 0; branchesValid = 0 }
    foreach ($class in $package.classes.class) {
        foreach ($line in $class.lines.line) {
            $part.linesValid++
            if ([int]$line.hits -gt 0) { $part.linesCovered++ }
            if ($line.branch -eq 'True' -and $line.'condition-coverage' -match '\((\d+)/(\d+)\)') {
                $part.branchesCovered += [int]$Matches[1]
                $part.branchesValid += [int]$Matches[2]
            }
        }
    }
    foreach ($key in @('linesCovered', 'linesValid', 'branchesCovered', 'branchesValid')) { $totals[$key] += $part[$key] }
    $packages += [pscustomobject]$part
}
[pscustomobject]@{
    source = $InputPath
    assemblies = $ownAssemblies
    totals = [pscustomobject]$totals
    linePercent = [math]::Round(100 * $totals.linesCovered / $totals.linesValid, 2)
    branchPercent = [math]::Round(100 * $totals.branchesCovered / $totals.branchesValid, 2)
    packages = $packages
} | ConvertTo-Json -Depth 5
