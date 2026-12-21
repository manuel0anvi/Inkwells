'use strict';

/* ══════════════════════════════════════════════════════════════════════
   SCHÖNE SCHRIFT: DIE ERKENNUNG VON WINDOWS, LOKAL UND OHNE NETZ

   Windows bringt eine Handschrifterkennung mit (Windows.UI.Input.Inking),
   auch für Deutsch. Sie läuft auf dem Rechner, braucht keinen Schlüssel
   und schickt nichts hinaus – und sie antwortet in wenigen Millisekunden.
   Genau das braucht „das Wort wird sofort schön": ein Modell im Netz
   brauchte Sekunden.

   >>> Warum ein PowerShell-Prozess und kein eigenes Modul <<<
   Die Erkennung ist eine WinRT-Schnittstelle. Aus Electron käme man nur
   über ein natives Modul heran, das für jede Electron-Fassung neu gebaut
   werden müsste. PowerShell 5.1 spricht WinRT von Haus aus. Ein einziger
   Prozess bleibt offen und bekommt die Striche zeilenweise als JSON – das
   Starten kostet etwa eine Sekunde, jede Anfrage danach Millisekunden.

   >>> Was zurückkommt <<<
   Windows teilt die Striche selbst in Wörter. Je Wort kommt der Text,
   die Ersatzlesarten, der Rahmen und die Nummern der Striche darin –
   so weiss die App, WELCHE Striche zu ersetzen sind und wo das Wort stand.

   Nur Windows. Anderswo antwortet erkenne() mit „nicht verfügbar", und
   die Funktion bleibt dort aus.
   ══════════════════════════════════════════════════════════════════════ */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

/* Das Skript steht als Text hier und wird beim ersten Gebrauch in den
   Datenordner geschrieben: aus einem asar-Archiv kann PowerShell keine
   Datei starten. Ein Wort im Skript, das hier hineingeschrieben wird, darf
   keinen Rückstrich oder Hochkomma-Gegenstrich brauchen (String.raw). */
const SKRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.UI.Input.Inking.InkStrokeBuilder,Windows.UI.Input.Inking,ContentType=WindowsRuntime]
[void][Windows.UI.Input.Inking.InkManager,Windows.UI.Input.Inking,ContentType=WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation` + "`" + String.raw`1' })[0]
$typ = [System.Collections.Generic.IReadOnlyList[Windows.UI.Input.Inking.InkRecognitionResult]]
function Warte($op) { $x = $asTask.MakeGenericMethod($typ).Invoke($null, @($op)); $x.Wait(-1) | Out-Null; $x.Result }

$probe = New-Object Windows.UI.Input.Inking.InkManager
$sprachen = @($probe.GetRecognizers() | ForEach-Object { $_.Name })
$rec = $probe.GetRecognizers() | Where-Object { $_.Name -like '*Deutsch' -and $_.Name -notlike '*Schweiz*' } | Select-Object -First 1
if (-not $rec) { $rec = $probe.GetRecognizers() | Where-Object { $_.Name -like '*Deutsch*' } | Select-Object -First 1 }
if (-not $rec) { $rec = $probe.GetRecognizers() | Select-Object -First 1 }
$bereit = @{ bereit = $true; erkenner = [string]$rec.Name } | ConvertTo-Json -Compress
[Console]::Out.WriteLine($bereit)

while ($true) {
  $zeile = [Console]::In.ReadLine()
  if ($null -eq $zeile) { break }
  $antwort = @{ id = 0; woerter = @() }
  try {
    $auftrag = $zeile | ConvertFrom-Json
    $antwort.id = $auftrag.id
    $im = New-Object Windows.UI.Input.Inking.InkManager
    $im.SetDefaultRecognizer($rec)
    $b = New-Object Windows.UI.Input.Inking.InkStrokeBuilder
    foreach ($s in $auftrag.striche) {
      $pts = New-Object 'System.Collections.Generic.List[Windows.Foundation.Point]'
      for ($i = 0; $i -lt $s.Count; $i += 2) { $pts.Add([Windows.Foundation.Point]::new([float]$s[$i], [float]$s[$i + 1])) }
      if ($pts.Count -eq 0) { $pts.Add([Windows.Foundation.Point]::new(0, 0)) }
      if ($pts.Count -lt 2) { $pts.Add($pts[0]) }
      $im.AddStroke($b.CreateStroke($pts))
    }
    $ids = @{}
    $k = 0
    foreach ($st in $im.GetStrokes()) { $ids[[string]$st.Id] = $k; $k++ }
    $ergebnis = Warte ($im.RecognizeAsync([Windows.UI.Input.Inking.InkRecognitionTarget]::All))
    $woerter = @()
    foreach ($r in $ergebnis) {
      $kand = @($r.GetTextCandidates())
      $nr = @($r.GetStrokes() | ForEach-Object { $ids[[string]$_.Id] })
      $rc = $r.BoundingRect
      $woerter += @{
        text = [string]$kand[0]
        alt = @($kand | Select-Object -Skip 1 -First 4 | ForEach-Object { [string]$_ })
        x0 = $rc.X; y0 = $rc.Y; x1 = $rc.X + $rc.Width; y1 = $rc.Y + $rc.Height
        striche = $nr
      }
    }
    $antwort.woerter = $woerter
  } catch {
    $antwort.fehler = [string]$_.Exception.Message
  }
  [Console]::Out.WriteLine(($antwort | ConvertTo-Json -Depth 6 -Compress))
}
`;

let prozess = null;
let bereit = null;          // Promise: der Prozess ist geladen
let erkenner = '';
let naechsteId = 1;
let puffer = '';
const offen = new Map();    // id → { ok, fehl, timer }
let ordner = null;

function istVerfuegbar() { return process.platform === 'win32'; }

function starte() {
  if (prozess) return bereit;
  const datei = path.join(ordner, 'inkwells-schoene-schrift.ps1');
  /* Mit Byte-Marke: Windows PowerShell 5.1 liest eine Datei ohne sie als
     ANSI, und ein Umlaut im Skript würde falsch gelesen. */
  fs.writeFileSync(datei, '﻿' + SKRIPT, 'utf8');
  prozess = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', datei],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  prozess.stdin.setDefaultEncoding('utf8');
  puffer = '';
  bereit = new Promise((ok, fehl) => {
    const frist = setTimeout(() => fehl(new Error('Die Erkennung von Windows startet nicht')), 20000);
    const lies = (zeile) => {
      let a; try { a = JSON.parse(zeile); } catch (e) { return; }
      if (a?.bereit) { clearTimeout(frist); erkenner = a.erkenner || ''; ok(); return; }
      const w = a && offen.get(a.id);
      if (!w) return;
      offen.delete(a.id); clearTimeout(w.timer);
      if (a.fehler) { w.fehl(new Error(a.fehler)); return; }
      /* ConvertTo-Json macht aus einer Liste mit EINEM Eintrag den Eintrag selbst */
      const liste = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
      w.ok(liste(a.woerter).map(r => ({
        text: String(r.text || ''), alt: liste(r.alt).map(String),
        x0: +r.x0, y0: +r.y0, x1: +r.x1, y1: +r.y1, striche: liste(r.striche).map(Number)
      })));
    };
    prozess.stdout.setEncoding('utf8');
    prozess.stdout.on('data', (stueck) => {
      puffer += stueck;
      let i;
      while ((i = puffer.indexOf('\n')) >= 0) { const z = puffer.slice(0, i).trim(); puffer = puffer.slice(i + 1); if (z) lies(z); }
    });
    prozess.on('exit', () => {
      clearTimeout(frist);
      prozess = null; bereit = null;
      for (const [id, w] of offen) { clearTimeout(w.timer); w.fehl(new Error('Die Erkennung wurde beendet')); offen.delete(id); }
      fehl(new Error('Die Erkennung wurde beendet'));
    });
    prozess.on('error', (e) => { clearTimeout(frist); prozess = null; bereit = null; fehl(e); });
    prozess.stderr.on('data', () => { /* Meldungen von PowerShell brauchen wir nicht */ });
  });
  bereit.catch(() => {});
  return bereit;
}

/**
 * @param {string} datenordner  wohin das Skript geschrieben wird (userData)
 */
function init(datenordner) { ordner = datenordner; }

/**
 * Liest Striche als Wörter.
 * @param {number[][]} striche  je Strich flach [x0,y0,x1,y1,…]
 * @returns {Promise<{text:string, alt:string[], x0:number,y0:number,x1:number,y1:number, striche:number[]}[]>}
 */
async function erkenne(striche) {
  if (!istVerfuegbar()) throw new Error('nicht verfügbar');
  if (!ordner) throw new Error('nicht bereit');
  await starte();
  return new Promise((ok, fehl) => {
    if (!prozess) { fehl(new Error('Die Erkennung läuft nicht')); return; }
    const id = naechsteId++;
    const timer = setTimeout(() => { offen.delete(id); fehl(new Error('Zeitüberschreitung')); }, 8000);
    offen.set(id, { ok, fehl, timer });
    prozess.stdin.write(JSON.stringify({ id, striche }) + '\n');
  });
}

function beende() {
  if (prozess) { try { prozess.kill(); } catch (e) { /* schon weg */ } }
  prozess = null; bereit = null;
}

function name() { return erkenner; }

module.exports = { init, erkenne, istVerfuegbar, beende, name };
