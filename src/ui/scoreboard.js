/* The scoreboard shown while Tab is held. Bomb defusal has a table per team with the
   rounds so far between them, free for all has one table, a zombie squad a short one. */
import { S } from "../core/state.js";
import { $, fmtTime } from "../core/utils";
import { NET } from "../net/common.js";
import { ids, me, nameOf, stat } from "../modes/ffa.js";
import { isDefuse, teamOf } from "../modes/defuse.js";
import { MAX_ROUNDS, HALF_ROUNDS, WIN_ROUNDS } from "../modes/defuseRules";
import { SCORE_LIMIT, standings } from "../modes/ffaRules";
import { headshotShare, roundMarks } from "../modes/scoreRules";
import { mapName } from "../modes/layouts";

var NS="http://www.w3.org/2000/svg";
var ICONS={         /* how a round was won, on a 16 by 16 grid */
  elim:"M8 1a6 6 0 0 0-6 6c0 2 1 3.500 2.500 4.500V15h7v-3.500C13 10.500 14 9 14 7a6 6 0 0 0-6-6zM5.500 6a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200zm5 0a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200z",
  bomb:"M8 0l1.700 4.300L14 2.300l-2 4.200 4 1.500-4 1.700 2 4-4.300-2L8 16l-1.700-4.300-4.300 2 2-4L0 8l4-1.500-2-4.200 4.300 2z",
  defuse:"M3 1l4 6-3.200 3.200a2.600 2.600 0 1 0 1.700 1.700L8 9.300l2.500 2.600a2.600 2.600 0 1 0 1.700-1.700L9 7l4-6-1.500-.5L8 5 4.500.5z",
  time:"M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm-1 3h2v3.600l2.600 2-1.200 1.600L7 8.600z"};
var WORDS={elim:"eliminated the other team",bomb:"the bomb exploded",defuse:"the bomb was defused",time:"time ran out"};

function el(tag,cls,text,parent){
  var e=document.createElement(tag);
  if (cls) e.className=cls;
  if (text!==undefined&&text!==null) e.textContent=text;
  if (parent) parent.appendChild(e);
  return e;
}
function lag(id,ping){
  if (NET.mode==="solo") return "–";
  if (id===me()) ping=NET.mode==="host"?0:NET.ping;
  if ((NET.players[id]||{}).slot===0) return "Host";
  return ping?Math.round(ping):"–";
}
function nameCell(row,id,tags){
  var box=el("div","sbname",null,el("td","",null,row)), name=nameOf(id);
  var pic=el("i","sbpic",name.slice(0,1).toUpperCase(),box);
  pic.style.background=(NET.players[id]||{}).color||"#9be33d";
  el("span","",name,box);
  tags.forEach(function(t){ el("b","sbtag"+(t==="Bomb"?" bomb":""),t,box); });
}
/* cols: [heading, class, text for a player id] */
function table(parent,list,cols,tags){
  var t=el("table","sbtable",null,parent), head=el("tr","",null,el("thead","",null,t)), body=el("tbody","",null,t);
  el("th","","Ping",head); el("th","","Player",head);
  cols.forEach(function(c){ el("th",c[1],c[0],head); });
  list.forEach(function(p){
    var row=el("tr",(p.id===me()?"you":"")+(p.dead?" dead":""),null,body);
    el("td","",lag(p.id,p.ping),row);
    nameCell(row,p.id,tags(p));
    cols.forEach(function(c){ el("td",c[1],c[2](p),row); });
  });
  if (!list.length){ var none=el("td","none","No players",el("tr","",null,body)); none.colSpan=cols.length+2; }
}
function people(side){
  return standings(ids().filter(function(id){ return !side||teamOf(id)===side; }).map(function(id){
    var s=stat(id);
    return {id:id,kills:s.kills,deaths:s.deaths,assists:s.assists,dmg:s.dmg,heads:s.heads,mvps:s.mvps,ping:s.ping,dead:s.dead};
  }));
}
var FIGHT=[["K","",function(p){ return p.kills; }],["D","",function(p){ return p.deaths; }],["A","",function(p){ return p.assists; }],
  ["HS%","opt3",function(p){ return headshotShare(p.heads,p.kills)+"%"; }],["DMG","opt3",function(p){ return Math.round(p.dmg); }]];

function team(parent,side,d){
  var list=people(side), mine=teamOf(me())===side, up=list.filter(function(p){ return !p.dead; }).length;
  var box=el("section","sbteam "+side,null,parent), left=el("div","sbside",null,box);
  el("span","",side==="ct"?"Counter-Terrorists":"Terrorists",left);
  el("b","",d.score[side],left);
  el("small","","Alive "+up+"/"+list.length,left);
  var cols=[["MVP","star",function(p){ return p.mvps?"★ "+p.mvps:""; }]].concat(FIGHT);
  /* what the other team can spend is theirs to know */
  cols.unshift(["Money","wide cash",function(p){ return mine?"$"+(d.money[p.id]||0):""; }]);
  table(box,list,cols,function(p){
    if (!mine) return [];
    return (d.bomb.carrier===p.id?["Bomb"]:[]).concat(d.kit[p.id]?["Kit"]:[]);
  });
}
function rounds(parent,d){
  var strip=el("div","sbrounds",null,parent), marks=roundMarks(d.hist||[],d.round);
  for (var i=1;i<=MAX_ROUNDS;i++){
    var slot=el("div","sbround"+(i===HALF_ROUNDS+1?" half":"")+(i===d.round?" now":""),null,strip), m=marks[i-1];
    el("span","no",i,slot);
    if (!m) continue;
    var svg=document.createElementNS(NS,"svg"), path=document.createElementNS(NS,"path");
    svg.setAttribute("viewBox","0 0 16 16"); svg.setAttribute("class",m.row+" w-"+m.side);
    svg.setAttribute("role","img"); svg.setAttribute("aria-label","Round "+i+", "+m.side.toUpperCase()+" won: "+WORDS[m.how]);
    path.setAttribute("d",ICONS[m.how]||ICONS.elim); path.setAttribute("fill","currentColor"); path.setAttribute("fill-rule","evenodd");
    svg.appendChild(path); slot.appendChild(svg);
  }
}
export function drawScoreboard(){
  var board=$("tab-board"), clock=$("tab-clock"), d=isDefuse()&&S.ffa.df;
  board.textContent="";
  $("tab-title").textContent=mapName(S.gameMode,S.mapId);
  if (d){
    $("tab-sub").textContent="Bomb Defusal · Round "+d.round+" of "+MAX_ROUNDS+" · First to "+WIN_ROUNDS;
    clock.textContent=(d.phase==="planted"?"Bomb ":"")+fmtTime(Math.max(0,Math.ceil(d.t)));
    clock.className=d.phase==="planted"?"bomb":"";
    team(board,"ct",d); rounds(board,d); team(board,"t",d);
    return;
  }
  $("tab-sub").textContent="Free For All · First to "+SCORE_LIMIT+" kills";
  clock.textContent=fmtTime(Math.ceil(S.ffa.time)); clock.className="";
  var list=people(), box=el("section","sbteam all",null,board), left=el("div","sbside",null,box);
  var place=list.findIndex(function(p){ return p.id===me(); })+1;
  el("span","","Your place",left); el("b","",place||"–",left); el("small","","of "+list.length,left);
  table(box,list,FIGHT,function(){ return []; });
}
/* A zombie squad: who is with you and how they are doing. Alone there is nothing to compare. */
export function drawSquad(){
  var board=$("tab-board"); board.textContent="";
  if (NET.mode==="solo") return;
  var box=el("section","sbteam all",null,board);
  var list=Object.keys(NET.players).map(function(id){ return NET.players[id]; }).filter(function(p){ return !p.away; })
    .sort(function(a,b){ return (b.kills||0)-(a.kills||0); });
  table(box,list.map(function(p){ return {id:p.id,ping:p.lag,dead:p.dead,downed:p.downed,p:p}; }),[
    ["Health","wide",function(r){ return r.dead?"Dead":r.downed?"Down":Math.max(0,Math.ceil(r.p.hp||0)); }],
    ["Armor","opt3",function(r){ return Math.round(r.p.armor||0); }],
    ["Level","",function(r){ return r.p.level||1; }],["Kills","",function(r){ return r.p.kills||0; }]],function(){ return []; });
}
