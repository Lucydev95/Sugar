#!/usr/bin/env node
const {spawn}=require("child_process"),fs=require("fs"),a=process.argv.slice(2),id=process.pid;
const log=(...x)=>fs.appendFileSync("/tmp/links.log",(Date.now()/1000%10000).toFixed(2)+" "+id+" "+x.join(" ")+"\n");
log("START",a[0],a[0]=="join"?a[1].slice(0,6)+" "+a[2]:a.slice(1).join(" "));
const c=spawn(__dirname+"/real-link",a,{stdio:["pipe","pipe","pipe"]});
process.stdin.on("data",d=>c.stdin.write(d));process.stdin.on("end",()=>{log("stdin end");c.stdin.end()});c.stdin.on("error",()=>{});
c.stdout.on("data",d=>{log("OUT",String(d).trim().slice(0,30));process.stdout.write(d)});c.stderr.on("data",d=>log("ERR",String(d).trim()));
c.on("exit",(x)=>{log("EXIT",x);process.exit(x??1)});process.on("SIGTERM",()=>{log("killed");c.kill("SIGKILL");process.exit(1)});
