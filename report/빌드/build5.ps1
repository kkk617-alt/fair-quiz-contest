$ErrorActionPreference="Continue"
$LOG="$PSScriptRoot\log7x.txt"; if(Test-Path $LOG){Remove-Item $LOG}
function L($m){ Add-Content -Path $LOG -Value $m -Encoding utf8 }
$sw=[Diagnostics.Stopwatch]::StartNew(); $DIR=$PSScriptRoot
$app=$null;$doc=$null
try{
$app=New-Object -ComObject Word.Application; $app.Visible=$false; $app.DisplayAlerts=0
$doc=$app.Documents.Open("$DIR\full3.html",[ref]$false,[ref]$false)
L("열기 $($sw.Elapsed.TotalSeconds.ToString('0.0'))s · 문단 $($doc.Paragraphs.Count) · 표 $($doc.Tables.Count) · 개체 $($doc.InlineShapes.Count)")

$ps=$doc.PageSetup; $ps.PageWidth=595.3; $ps.PageHeight=841.9
$ps.TopMargin=72; $ps.BottomMargin=72; $ps.LeftMargin=85; $ps.RightMargin=65
L("1 A4        $([math]::Round($ps.PageWidth,1)) x $([math]::Round($ps.PageHeight,1)) pt")
$doc.AutoHyphenation=$false
$nst=$doc.Styles.Item(-1); $nst.ParagraphFormat.FirstLineIndent=21
$nst.ParagraphFormat.HangingPunctuation=$true; $nst.ParagraphFormat.WordWrap=$true
$doc.Styles.Item(-2).ParagraphFormat.FirstLineIndent=0
L("5 들여쓰기  표준 첫줄 $($nst.ParagraphFormat.FirstLineIndent) pt")
L("7 분절방지  Hyphenation=$($doc.AutoHyphenation) HangingPunctuation=$($nst.ParagraphFormat.HangingPunctuation)")

# 그림 — 비율 유지. ER(1)과 가로로 긴 화면(7·8·9)은 본문 폭까지
$최대폭=260.0; $최대높=420.0; $큰그림=@(1,7,8,9); $그림번호=0; $g=0; $kkk=0; $보고=@()
for($i=1;$i -le $doc.InlineShapes.Count;$i++){
  $sh=$doc.InlineShapes.Item($i)
  if($sh.Type -ne 3 -and $sh.Type -ne 4){ continue }
  $그림번호++
  $imgW0=$sh.Width; $imgH0=$sh.Height
  if($imgW0 -le 0 -or $imgH0 -le 0){ continue }
  $imgR=$imgH0/$imgW0
  $한계폭=$최대폭; $한계높=$최대높
  if($큰그림 -contains $그림번호){ $한계폭=440.0; $한계높=640.0 }
  $imgW=[Math]::Min($한계폭,$imgW0); $imgH=$imgW*$imgR
  if($imgH -gt $한계높){ $imgH=$한계높; $imgW=$imgH/$imgR }
  $sh.LockAspectRatio=-1; $sh.Width=$imgW; $sh.Height=$imgH
  $sh.Range.ParagraphFormat.Alignment=1; $sh.Range.ParagraphFormat.FirstLineIndent=0
  try{ $lf=$sh.LinkFormat; if($lf -ne $null){ $lf.SavePictureWithDocument=$true; $lf.BreakLink(); $kkk++ } }catch{}
  $보고 += ("     그림$그림번호 " + [math]::Round($imgW0,0) + "x" + [math]::Round($imgH0,0) + " -> " + [math]::Round($sh.Width,0) + "x" + [math]::Round($sh.Height,0) + " pt (비율 " + [math]::Round($sh.Height/$sh.Width,3) + " / 원본 " + [math]::Round($imgR,3) + ")")
  $g++
}
L("가 그림      $g 개 크기 지정 · 링크 끊음 $kkk")
$보고 | ForEach-Object { L($_) }

$t=0
for($i=1;$i -le $doc.Tables.Count;$i++){ $tb=$doc.Tables.Item($i)
  try{ $tb.Borders.Item(-1).LineStyle=7; $tb.Borders.Item(-3).LineStyle=7; $tb.Rows.AllowBreakAcrossPages=$false; $tb.Rows.Item(1).HeadingFormat=$true; $t++ }catch{} }
L("4 표 쌍선   $t/$($doc.Tables.Count) · 머리행 반복 · 행 쪽넘김 금지")

# 참고문헌 내어쓰기
$ref=0
for($i=$doc.Paragraphs.Count; $i -ge 1 -and $ref -lt 4; $i--){
  $pp=$doc.Paragraphs.Item($i); $x=$pp.Range.Text.Trim()
  if($x.Length -gt 10 -and $x -match '2026'){ $pp.Format.LeftIndent=28; $pp.Format.FirstLineIndent=-28; $ref++ } }
L("8 내어쓰기  참고문헌 $ref 항목")

# 목차 — 자리표시 문단에 넣고 표시 글자는 지운다
# 「목차」 제목을 새 쪽에서 시작시킨다
$목차쪽=0
for($i=1;$i -le 40;$i++){ $pp=$doc.Paragraphs.Item($i)
  if($pp.Range.Text.Trim() -eq "목차"){ $pp.Format.PageBreakBefore=$true; $목차쪽=$i; break } }
L("   목차 제목 문단 $목차쪽 번에 쪽 나눔")

$f=$doc.Content.Find; $f.ClearFormatting(); $f.Text="__TOC_HERE__"; $f.Forward=$true; $f.Wrap=0
if($f.Execute()){
  $mark=$f.Parent.Paragraphs.Item(1).Range
  $at=$doc.Range($mark.Start,$mark.Start)
  $toc=$doc.TablesOfContents.Add($at,$true,1,3,$true,"",$true,$true); $toc.Update()
  $tocS=$toc.Range.Start; $tocE=$toc.Range.End
  # 자리표시 글자 제거
  $f2=$doc.Content.Find; $f2.ClearFormatting(); $f2.Text="__TOC_HERE__"; $f2.Replacement.Text=""; $f2.Wrap=0
  [void]$f2.Execute([ref]"__TOC_HERE__",[ref]$false,[ref]$false,[ref]$false,[ref]$false,[ref]$false,[ref]$true,[ref]0,[ref]$false,[ref]"",[ref]2)
  # 목차 뒤 = 앞부분 끝 → 구역 나눔
  $doc.Range($toc.Range.End,$toc.Range.End).InsertBreak(2)
  L("6 목차      $($toc.Range.Paragraphs.Count) 줄 · 쪽수 오른쪽정렬=$($toc.RightAlignPageNumbers) · 범위 $tocS~$tocE")
} else { L("!! 목차 자리표시 못 찾음") }

# 장마다 구역 나눔
$h1=@()
for($i=1;$i -le $doc.Paragraphs.Count;$i++){ $pp=$doc.Paragraphs.Item($i)
  if($pp.OutlineLevel -eq 1){ $st=$pp.Range.Start
    if($tocS -ne $null -and $st -ge $tocS -and $st -le ($tocE+4)){ continue }
    $h1 += $st } }
L("3 장 새쪽   1수준 제목 $($h1.Count) 개 · $($sw.Elapsed.TotalSeconds.ToString('0.0'))s")
[array]::Reverse($h1)
foreach($pos in $h1){ if($pos -gt 0){ $doc.Range($pos,$pos).InsertBreak(2) } }
L("2 구역      $($doc.Sections.Count) 개")

for($s=1;$s -le $doc.Sections.Count;$s++){ $doc.Sections.Item($s).PageSetup.DifferentFirstPageHeaderFooter=$true }
for($s=1;$s -le $doc.Sections.Count;$s++){
  $sec=$doc.Sections.Item($s)
  if($s -eq 1){
    $fo=$sec.Footers.Item(1); $fo.LinkToPrevious=$false
    [void]$fo.PageNumbers.Add(1,$false); $fo.PageNumbers.NumberStyle=2
    $fo.PageNumbers.RestartNumberingAtSection=$true; $fo.PageNumbers.StartingNumber=1
    $hx=$sec.Headers.Item(1); $hx.LinkToPrevious=$false; $hx.Range.Text=""
  } else {
    $fx=$sec.Footers.Item(1); $fx.LinkToPrevious=$false; $fx.Range.Text=""
    $fy=$sec.Footers.Item(2); $fy.LinkToPrevious=$false; $fy.Range.Text=""
    $he=$sec.Headers.Item(1); $he.LinkToPrevious=$false
    [void]$he.PageNumbers.Add(1,$false); $he.PageNumbers.NumberStyle=0
    if($s -eq 2){ $he.PageNumbers.RestartNumberingAtSection=$true; $he.PageNumbers.StartingNumber=1 }
    else{ $he.PageNumbers.RestartNumberingAtSection=$false }
  }
}
$f1=$doc.Sections.Item(1).Footers.Item(1); $h2=$doc.Sections.Item(2).Headers.Item(1)
L("나 쪽번호    앞부분: 하단 중앙 style=$($f1.PageNumbers.NumberStyle)(2=로마소문자) 정렬=$($f1.PageNumbers.Item(1).Alignment)")
L("           본문: 상단 중앙 style=$($h2.PageNumbers.NumberStyle)(0=아라비아) 재시작=$($h2.PageNumbers.RestartNumberingAtSection) $($h2.PageNumbers.StartingNumber)부터")

$doc.Repaginate()
if($doc.TablesOfContents.Count -gt 0){ $doc.TablesOfContents.Item(1).Update(); $doc.Repaginate(); L("목차 쪽수 다시 셈") }

# 목차에서 「참고문헌」 줄만 「부록」 줄과 같은 수준으로 맞춘다.
# 지침 3.4절(인쇄 9쪽): 「참고문헌 및 부록은 번호를 붙이지 않으며, 장의 번호와 같이
# 맨 왼쪽에 끝을 맞추어 씀」. 본문 제목 수준(h2)과 쪽 시작 위치는 건드리지 않고
# 목차에 표시되는 수준만 바꾼다.
if($doc.TablesOfContents.Count -gt 0){
  $tocR=$doc.TablesOfContents.Item(1).Range
  $부록줄=$null; $참고줄=$null
  for($k=1;$k -le $tocR.Paragraphs.Count;$k++){
    $pp=$tocR.Paragraphs.Item($k)
    $앞=(($pp.Range.Text -split "`t")[0] -replace "[`r`n]","").Trim()
    if($앞 -eq "부록" -and $부록줄 -eq $null){ $부록줄=$pp }
    if($앞 -eq "참고문헌" -and $참고줄 -eq $null){ $참고줄=$pp }
  }
  if($부록줄 -ne $null -and $참고줄 -ne $null){
    $전=$참고줄.Style.NameLocal
    $참고줄.Style=$부록줄.Style
    $참고줄.Format.LeftIndent=$부록줄.Format.LeftIndent
    $참고줄.Format.FirstLineIndent=$부록줄.Format.FirstLineIndent
    $참고줄.Range.ParagraphFormat.TabStops.ClearAll()
    for($q=1;$q -le $부록줄.Range.ParagraphFormat.TabStops.Count;$q++){
      $ts=$부록줄.Range.ParagraphFormat.TabStops.Item($q)
      [void]$참고줄.Range.ParagraphFormat.TabStops.Add($ts.Position,$ts.Alignment,$ts.Leader)
    }
    L("다 목차정렬  참고문헌 $전 -> $($참고줄.Style.NameLocal) · 왼쪽들여 $($참고줄.Format.LeftIndent)=부록 $($부록줄.Format.LeftIndent)")
  } else { L("!! 목차에서 참고문헌/부록 줄을 못 찾음 (부록=$($부록줄 -ne $null) 참고=$($참고줄 -ne $null))") }
  $doc.Repaginate()
}
$dx=[IO.Path]::Combine($DIR,"보고서.docx"); $px=[IO.Path]::Combine($DIR,"보고서.pdf")
try{ $doc.SaveAs2($dx,12); L("SaveAs2 OK") }catch{ L("SaveAs2 실패: $($_.Exception.Message.Split([char]10)[0])") }
try{ $doc.ExportAsFixedFormat($px,17,$false,0,0,1,0,0,$true,$true,0,$true,$true,$false); L("Export OK") }catch{ L("Export 실패: $($_.Exception.Message.Split([char]10)[0])") }
if($doc.TablesOfContents.Count -gt 0){ $toc2=$doc.TablesOfContents.Item(1)
  for($k=1;$k -le $toc2.Range.Paragraphs.Count;$k++){ L("           | " + (($toc2.Range.Paragraphs.Item($k).Range.Text) -replace "[`r`n`t]+"," ").Trim()) } }
L("완료        $($doc.ComputeStatistics(2))쪽 · $($sw.Elapsed.TotalSeconds.ToString('0.0'))s")
}catch{ L("치명: $($_.Exception.Message)") }
finally{ if($doc){try{$doc.Close(0)}catch{}}; if($app){try{$app.Quit()}catch{}} }
