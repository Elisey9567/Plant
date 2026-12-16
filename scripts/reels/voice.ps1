param($InputFile,$Audio,$Marks)
Add-Type -AssemblyName System.Speech
Add-Type -ReferencedAssemblies System.Speech -TypeDefinition @"
using System;
using System.IO;
using System.Speech.Synthesis;
public class DraftVoice {
 public static void Render(string name,string xml,string audio,string marks) {
  using(var voice=new SpeechSynthesizer())
  using(var writer=new StreamWriter(marks)) {
   if(name.Length>0) voice.SelectVoice(name);
   voice.BookmarkReached+=(s,e)=>writer.WriteLine(e.Bookmark+" "+(long)e.AudioPosition.TotalMilliseconds);
   voice.SetOutputToWaveFile(audio);
   voice.SpeakSsml(xml);
  }
 }
}
"@
$ErrorActionPreference='Stop'
$data=Get-Content -Raw -Encoding UTF8 $InputFile | ConvertFrom-Json
[DraftVoice]::Render($data.voice,$data.xml,$Audio,$Marks)
