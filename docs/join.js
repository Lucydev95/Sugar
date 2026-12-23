"use strict";
addEventListener("hashchange",()=>location.reload());
const $=id=>document.getElementById(id);
// The language of the browser, or else English.
const texts={
 en:{
  confirm:"Open Sugar to confirm the invitation. If nothing happens, copy the invite and paste it into Join a server. Keep this link private.",
  copied:"Invite copied."
 },
 hu:{
  title:"Csatlakozás szerverhez",
  info:"Nyiss meg egy baráttól kapott privát meghívót, hogy csatlakozz a szerveréhez.",
  open:"Sugar megnyitása",
  copy:"Meghívó másolása",
  need:"Nincs még Sugarod?",
  download:"Töltsd le Windowsra vagy Linuxra",
  back:", aztán gyere vissza ide.",
  rules:"Szabályok",
  privacy:"Adatvédelem",
  confirm:"A meghívó jóváhagyásához nyisd meg a Sugart. Ha nem történik semmi, másold ki a meghívót, és illeszd be a Csatlakozás szerverhez résznél. Ezt a linket ne add tovább.",
  copied:"Meghívó másolva."
 },
 pl:{
  title:"Dołącz do serwera",
  info:"Otwórz prywatne zaproszenie od znajomego, aby dołączyć do jego serwera.",
  open:"Otwórz Sugar",
  copy:"Kopiuj zaproszenie",
  need:"Nie masz Sugar?",
  download:"Pobierz dla Windows lub Linux",
  back:", a potem wróć tutaj.",
  rules:"Zasady",
  privacy:"Prywatność",
  confirm:"Otwórz Sugar, aby potwierdzić zaproszenie. Jeśli nic się nie dzieje, skopiuj zaproszenie i wklej je w sekcji Dołącz do serwera. Zachowaj ten link dla siebie.",
  copied:"Skopiowano zaproszenie."
 }
};
const language=(navigator.language||"").slice(0,2).toLowerCase();
const text=Object.hasOwn(texts,language)?texts[language]:texts.en;
if(text.title){
 document.documentElement.lang=language;
 document.title=text.title+" · Sugar";
 for(const id of ["title","info","open","copy","need","download","back","rules","privacy"])$(id).textContent=text[id];
 for(const id of ["rules","privacy"])$(id).href=id+"."+language+".html";
}
const token=location.hash.slice(1);
if (/^[A-Za-z0-9_-]{130}$/.test(token)){
 const deep="sugar://join/"+token;
 $("info").textContent=text.confirm;
 $("actions").hidden=false;
 $("open").href=deep;
 $("copy").onclick=async()=>{
 try{await navigator.clipboard.writeText(deep);$("status").textContent=text.copied}
 catch{$("status").textContent=deep}
 };
 if(window.top===window.self)location.href=deep;
}
