"use strict";
addEventListener("hashchange",()=>location.reload());
const token=location.hash.slice(1);
if (/^[A-Za-z0-9_-]{130}$/.test(token)){
 const $=id=>document.getElementById(id);
 const deep="sugar://join/"+token;
 $("info").textContent="Open Sugar to confirm the invitation. If nothing happens, copy the invite and paste it into Join a server. Keep this link private.";
 $("actions").hidden=false;
 $("open").href=deep;
 $("copy").onclick=async()=>{
 try{await navigator.clipboard.writeText(deep);$("status").textContent="Invite copied."}
 catch{$("status").textContent=deep}
 };
 if(window.top===window.self)location.href=deep;
}
