import{Fragment,useState,useMemo,useRef,useEffect,useLayoutEffect,useCallback}from"react";

// ── CONSTANTS ──────────────────────────────────────────────────
const C={
bg:"#0a0f1e",card:"#0f172a",border:"#1e293b",
green:"#6ee7b7",red:"#fb7185",amber:"#fbbf24",purple:"#a78bfa",cyan:"#06b6d4",
t1:"#f1f5f9",t2:"#94a3b8",t3:"#64748b",t4:"#475569",t5:"#334155",
inc:"rgba(110,231,183,.08)",exp:"rgba(251,113,133,.08)",
incDk:"#0d2420",expDk:"#1f0d12",
};
const F={mono:"'JetBrains Mono',monospace",sans:"'DM Sans',sans-serif"};

const INCOME_CATS=["Salary","Freelance","Rental Income","Utilities Reimbursement","Investment Returns","Benefits","Government Benefits","Other Income"];
// Money in that isn't earnings: bank rows only, not budget entries.
const NOT_INCOME_CATS=["Not income","Investment withdrawal"];
const BANK_INCOME_CATS=[...INCOME_CATS,...NOT_INCOME_CATS];
const EXPENSE_CATS=["Mortgage","Rent","Utilities","Groceries","Transport","Insurance","Rates","Subscriptions","Health","Entertainment","Clothing","House Maintenance","Personal Care","Shopping","Sports & Leisure","Eating & Drinking Out","Pet Care","Garden & Home","Gifts & Donations","Kids","Savings Goal","Sinking Fund","Investments","Travel","Car & Maintenance","Fines","Debt Repayment","Other"];
const SAVINGS_CATS=new Set(["Savings Goal","Investments","Sinking Fund"]);
const INVEST_CATS=new Set(["Investments"]);
const FIXED_CATS=new Set(["Mortgage","Rent","Rates","Insurance","Subscriptions"]);
const CAT_COLORS={"Mortgage":"#fb7185","Rent":"#f97316","Utilities":"#fbbf24","Groceries":"#6ee7b7","Transport":"#67e8f9","Insurance":"#a78bfa","Rates":"#f472b6","Subscriptions":"#818cf8","Health":"#34d399","Entertainment":"#e879f9","Clothing":"#38bdf8","House Maintenance":"#fb923c","Personal Care":"#f0abfc","Shopping":"#fdba74","Sports & Leisure":"#86efac","Eating & Drinking Out":"#fca5a5","Pet Care":"#6ee7b7","Garden & Home":"#a3e635","Gifts & Donations":"#f9a8d4","Kids":"#93c5fd","Savings Goal":"#4ade80","Investments":"#06b6d4","Travel":"#818cf8","Car & Maintenance":"#94a3b8","Fines":"#ef4444","Debt Repayment":"#fb923c","Sinking Fund":"#38bdf8","Other":"#94a3b8","Salary":"#6ee7b7","Freelance":"#67e8f9","Rental Income":"#a78bfa","Utilities Reimbursement":"#2dd4bf","Investment Returns":"#06b6d4","Benefits":"#fbbf24","Government Benefits":"#fbbf24","Other Income":"#f472b6"};
const SPLIT_CATS=[
{key:'freedom_fund',label:'Freedom Fund',color:C.green},
{key:'valuable_liability',label:'Valuable Liability',color:C.cyan},
{key:'cash',label:'Cash & Planned Spending',color:C.amber},
{key:'debt',label:'Debt',color:C.red},
];
const PERIODS=[{key:"weekly",label:"Weekly",days:7},{key:"fortnightly",label:"Fortnightly",days:14},{key:"monthly",label:"Monthly",days:30.44},{key:"yearly",label:"Yearly",days:365}];
const RECUR_OPT=["One-off","Weekly","Fortnightly","Monthly","Quarterly","Yearly","Variable"];
const DAYS_SHORT=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const MON_SHORT=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const RECURDAYS={Weekly:7,Fortnightly:14,Monthly:30.44,Quarterly:91.31,Yearly:365};
const PWORD={weekly:"week",fortnightly:"fortnight",monthly:"month",yearly:"year"};
const AKAHU_ACCOUNT_RULES={
'Main':{treat:'transactions'},
'Travel':{treat:'savings'},
'Sony 200-600mm':{treat:'savings'},
'Utilities':{treat:'sinking',depositCategory:'Utilities'},
'Rainy Day':{treat:'savings'},
'Holding Account':{treat:'transactions'},
'Student Loan':{treat:'balance_only'},
'Sharesies':{treat:'balance_only'},
'Rates':{treat:'sinking',depositCategory:'Rates'},
'Gift Fund':{treat:'sinking',depositCategory:'Gifts & Donations'},
'House Insurance':{treat:'sinking',depositCategory:'Insurance'},
'Mortgage':{treat:'sinking',depositCategory:'Mortgage'},
};
const TREAT_OPTIONS=[
{key:'transactions',label:'Everyday account',desc:'Normal spending account. Transfers between your own accounts are hidden automatically.'},
{key:'savings',label:'Savings',desc:'Deposits show as a visible savings contribution.'},
{key:'sinking',label:'Sinking fund',desc:'Money set aside for a known future bill. Deposits count as spending; the eventual bill payment does not.'},
{key:'loan',label:'Loan / debt',desc:'Payments into this account are debt repayments. Interest charged is ignored.'},
{key:'balance_only',label:'Balance only',desc:'Track the balance, ignore all transactions.'},
];

// ── HELPERS ────────────────────────────────────────────────────
const today=new Date();
const fmt=n=>{const s=Math.abs(n).toLocaleString("en-NZ",{minimumFractionDigits:2,maximumFractionDigits:2});return `$${s.endsWith('.00')?s.slice(0,-3):s}`;};
const fmtS=n=>`$${Math.abs(n).toLocaleString("en-NZ",{minimumFractionDigits:0,maximumFractionDigits:0})}`;
const fmtMonYY=d=>`${MON_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
const fmtN=n=>n%1===0?n.toFixed(0):n.toFixed(1);
const pad=n=>String(n).padStart(2,"0");
const dateKey=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const localDateFromTimestamp=ts=>{if(!ts)return null;const d=new Date(ts);return isNaN(d)?null:dateKey(d);};
const todayStr=dateKey(today);
const PAY_CYCLE_ANCHOR=new Date(2026,4,5); // Tue 5 May 2026 payday, local midnight
// Period containing today (offset 0, end = today) or a previous full period (offset -1, -2, …).
// Weekly and fortnightly align to the pay cycle (PAY_CYCLE_ANCHOR's weekday, Tuesday);
// monthly and yearly are calendar periods. Returns local-midnight dates.
function getPeriodRange(periodKey,offset=0){
const now=new Date();
const t=new Date(now.getFullYear(),now.getMonth(),now.getDate());
let start,fullEnd;
if(periodKey==='weekly'||periodKey==='fortnightly'){
const len=periodKey==='weekly'?7:14;
const since=Math.round((t-PAY_CYCLE_ANCHOR)/86400000);
const into=((since%len)+len)%len;
start=new Date(t);start.setDate(start.getDate()-into+offset*len);
fullEnd=new Date(start);fullEnd.setDate(fullEnd.getDate()+len-1);
}else if(periodKey==='monthly'){start=new Date(t.getFullYear(),t.getMonth()+offset,1);fullEnd=new Date(t.getFullYear(),t.getMonth()+offset+1,0);}
else if(periodKey==='yearly'){start=new Date(t.getFullYear()+offset,0,1);fullEnd=new Date(t.getFullYear()+offset,11,31);}
else{start=new Date(t);fullEnd=new Date(t);}
const end=offset===0&&fullEnd>t?t:fullEnd;
return{start,end,fullEnd,length:Math.round((fullEnd-start)/86400000)+1};
}
function getPeriodStart(periodKey){return getPeriodRange(periodKey,0).start;}
function getTransactionsForPeriod(transactions,range){
const startStr=dateKey(range.start),endStr=dateKey(range.end);
return transactions.filter(t=>t.date>=startStr&&t.date<=endStr);
}
// Money leaving the user's accounts (daily chart, calendar): hides transfers into savings and sinking
// funds, and a loan repayment already shown as its sinking-fund payout.
// Spend so far this period, plus the average of the last 3 fully covered periods from the same point
// (day d, or month d for yearly) to their end. One function for the pace line and the daily chart's
// projection so they always agree. Periods that start before the earliest stored transaction, or
// have no transactions, are skipped.
function projectPeriodSpend(transactions,periodKey,filter){
if(!transactions.length)return null;
const range=getPeriodRange(periodKey,0);const t0=parseDt(todayStr);const yearly=periodKey==='yearly';
const d=yearly?t0.getMonth()+1:Math.round((t0-range.start)/86400000)+1;
const length=yearly?12:range.length;
const sum=(from,to,f=filter)=>{const a=dateKey(from),b=dateKey(to);return transactions.filter(t=>t.date>=a&&t.date<=b&&f(t)).reduce((s,t)=>s+Math.abs(t.amount),0);};
const cutOf=r=>{if(yearly)return new Date(r.start.getFullYear(),d,0);const c=new Date(r.start);c.setDate(c.getDate()+d-1);return c;};
const earliest=transactions.reduce((a,t)=>t.date<a?t.date:a,transactions[0].date);
const spent=sum(range.start,t0);
const usually=t=>isRepeating(t)&&filter(t);const past=[];
for(let k=1;k<=3;k++){
const r=getPeriodRange(periodKey,-k);
if(dateKey(r.start)<earliest||!getTransactionsForPeriod(transactions,r).length)continue;
const cut=cutOf(r);const next=new Date(cut);next.setDate(next.getDate()+1);
past.push({byNow:sum(r.start,cut,usually),rest:next>r.fullEnd?0:sum(next,r.fullEnd,usually)});
}
const avg=k=>past.length?past.reduce((a,p)=>a+p[k],0)/past.length:null;
const restAvg=avg('rest');
return{range,d,length,spent,periods:past.length,usual:avg('byNow'),restAvg,projected:restAvg==null?null:spent+restAvg};
}
// What's scheduled to fall due between two dates (inclusive): recurring entries on their due dates,
// Variable entries prorated by days, One-off entries dated inside the range.
function scheduledForRange(entries,from,to,filter=()=>true){
const days=datesInRange(from,to);let total=0;
entries.filter(filter).forEach(e=>{
if(e.recur==='Variable'){if(parseDt(e.startDate)<=to)total+=varRecent(e)*(days.length/30.44);return;}
days.forEach(d=>{if(occursOn(e,d))total+=Number(e.amount)||0;});
});
return total;
}
// Salary and Rental Income budgeted to arrive by the end of the period but not in the bank yet. Each due
// date is matched to one payment of the same kind, nearest amount then nearest day; the previous period is
// matched too, so a late payment from then isn't taken for this one.
function incomeStillDue(entries,transactions,range){
const from=new Date(range.start);from.setDate(from.getDate()-14);const out=[];
['Salary','Rental Income'].forEach(cat=>{
const due=[];
entries.filter(e=>e.type==='income'&&e.category===cat&&Number(e.amount)>0&&e.recur!=='Variable').forEach(e=>datesInRange(from,range.fullEnd).forEach(d=>{if(occursOn(e,d))due.push({date:d,amount:Number(e.amount),near:e.recur==='Weekly'?3:7});}));
if(!due.length)return;
const a=addDaysKey(dateKey(from),-7);
const paid=transactions.filter(t=>t.ledgerlyType==='income'&&t.ledgerlyCategory===cat&&t.date>=a&&t.date<=todayStr);
const pairs=[];
due.forEach((d,i)=>paid.forEach((t,j)=>{const gap=Math.abs(daysBetween(d.date,parseDt(t.date))),diff=Math.abs(Math.abs(t.amount)-d.amount)/d.amount;if(gap<=d.near&&(cat==='Salary'||diff<=0.25))pairs.push({i,j,gap,diff});}));
const di=new Set(),pj=new Set();
pairs.sort((x,y)=>x.diff-y.diff||x.gap-y.gap).forEach(({i,j})=>{if(di.has(i)||pj.has(j))return;di.add(i);pj.add(j);});
const amount=due.filter((d,i)=>!di.has(i)&&d.date>=range.start).reduce((s,d)=>s+d.amount,0);
if(amount>0)out.push({label:cat==='Salary'?'salary':'board',amount});
});
return out;
}
const isOutflowTx=t=>t.ledgerlyType==='expense'&&!(t.isSavingsDeposit&&!INVEST_CATS.has(t.ledgerlyCategory))&&!t.isSinkingFundDeposit&&!t.linkedPayoutId;
// "Doesn't repeat": counts in its own period, but not in long-run averages, projections or FI figures.
const isRepeating=t=>!t.oneOff;
// Interest and other money in can carry the savings flag from an old sync: it's income, never savings.
const isSavingsRow=t=>t.ledgerlyType==='expense'&&(t.isSavingsDeposit||SAVINGS_CATS.has(t.ledgerlyCategory));
const isSavingsDepositRow=t=>t.ledgerlyType==='expense'&&!!t.isSavingsDeposit;
const isTrueExpTx=t=>t.ledgerlyType==='expense'&&!t.isSavingsDeposit&&!t.isSinkingFundPayout&&t.fundedFromTreat!=='sinking'&&!SAVINGS_CATS.has(t.ledgerlyCategory);
const fmtRangeDay=d=>`${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()]} ${d.getDate()} ${MON_SHORT[d.getMonth()]}`;
// Paydays on the fortnightly cycle that fall in a given month.
function cyclePaydaysInMonth(year,month){
let n=0;const last=new Date(year,month+1,0).getDate();
for(let day=1;day<=last;day++){const d=new Date(year,month,day);const k=Math.round((d-PAY_CYCLE_ANCHOR)/86400000);if(((k%14)+14)%14===0)n++;}
return n;
}
// Typed amounts: "$1,234" means 1234.
const plainNum=v=>String(v??'').replace(/[$,\s]/g,'');
const typed=e=>plainNum(e.target.value);
const num=v=>{const n=Number(plainNum(v));return isFinite(n)?n:0;};
const parseDt=s=>{const[y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d);};

function varActual(e,mk){
if(!e.actuals||!e.actuals.length)return e.amount;
const f=e.actuals.find(a=>a.date===mk);
return f!=null?f.amount:e.amount;
}
function varRecent(e){
if(!e.actuals||!e.actuals.length)return e.amount;
return[...e.actuals].sort((a,b)=>b.date.localeCompare(a.date))[0].amount;
}
const periodAmt=(e,pDays)=>{
if(e.recur==="One-off")return e.amount;
if(e.recur==="Variable")return varRecent(e)*(pDays/30.44);
return e.amount*(pDays/(RECURDAYS[e.recur]||30.44));
};
// ── KiwiSaver ──
const KS_PAYS_PER_YEAR={weekly:52,fortnightly:26,monthly:12};
const KS_RECUR={weekly:"Weekly",fortnightly:"Fortnightly",monthly:"Monthly"};
const KS_GOVT_ANNUAL_MAX=260.72;
const DEFAULT_KS_CFG={enabled:false,grossPerPay:'',payFrequency:'fortnightly',employeePct:'3.5',employerPct:'3.5',esctPct:'30',govtContribution:true};
function ksPerPay(cfg){
const zero={employee:0,employer:0,govt:0,total:0};
if(!cfg||!cfg.enabled)return zero;
const gross=Number(cfg.grossPerPay)||0;
const pays=KS_PAYS_PER_YEAR[cfg.payFrequency]||26;
const employee=gross*(Number(cfg.employeePct)||0)/100;
const employer=gross*(Number(cfg.employerPct)||0)/100*(1-(Number(cfg.esctPct)||0)/100);
const govt=cfg.govtContribution?KS_GOVT_ANNUAL_MAX/pays:0;
return{employee,employer,govt,total:employee+employer+govt};
}
const isIncomeTx=t=>t.ledgerlyType==='income'&&!NOT_INCOME_CATS.includes(t.ledgerlyCategory);
const isSalaryTx=t=>t.ledgerlyType==='income'&&t.ledgerlyCategory==='Salary';
// KiwiSaver settings are saved with the date they changed (cfg.history), so past periods keep the ones that
// applied then. Before the first saved change, the current settings are used.
const ksCfgAt=(cfg,dateStr)=>{const h=(cfg&&cfg.history||[]).filter(x=>x.from<=dateStr);return h.length?h.reduce((a,b)=>b.from>a.from?b:a):cfg;};
function changeKsCfg(cfg,changes){
const{history=[],...settings}={...cfg,...changes};
return{...settings,history:[...history.filter(x=>x.from!==todayStr),{from:todayStr,...settings}]};
}
// Budget: per-period equivalent via periodAmt. Actuals: one pay's contributions per Salary transaction.
function ksForPeriod(cfg,{actuals=false,txs=[],pDays=30.44}={}){
if(actuals)return txs.filter(isSalaryTx).reduce((s,t)=>{const p=ksPerPay(ksCfgAt(cfg,t.date));return{employee:s.employee+p.employee,employer:s.employer+p.employer,govt:s.govt+p.govt,total:s.total+p.total};},{employee:0,employer:0,govt:0,total:0});
const pp=ksPerPay(cfg);
if(!pp.total)return{...pp,total:0};
const mult=periodAmt({amount:1,recur:KS_RECUR[cfg.payFrequency]||"Fortnightly"},pDays);
return{employee:pp.employee*mult,employer:pp.employer*mult,govt:pp.govt*mult,total:pp.total*mult};
}
const dayMatchesClamped=(d,start)=>{
const lastDay=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
return d.getDate()===Math.min(start.getDate(),lastDay);
};
function occursOn(e,date){
const start=parseDt(e.startDate);start.setHours(0,0,0,0);
const d=new Date(date);d.setHours(0,0,0,0);
if(d<start)return false;
if(e.recur==="One-off")return dateKey(d)===e.startDate;
const diff=Math.round((d-start)/86400000);
if(e.recur==="Weekly")return diff%7===0;
if(e.recur==="Fortnightly")return diff%14===0;
if(e.recur==="Monthly"||e.recur==="Variable")return dayMatchesClamped(d,start);
if(e.recur==="Quarterly"){
if(!dayMatchesClamped(d,start))return false;
const monthDiff=(d.getFullYear()-start.getFullYear())*12+(d.getMonth()-start.getMonth());
return monthDiff>=0&&monthDiff%3===0;
}
if(e.recur==="Yearly")return dayMatchesClamped(d,start)&&d.getMonth()===start.getMonth();
return false;
}
function datesInRange(from,to){
const out=[],cur=new Date(from);cur.setHours(0,0,0,0);
const end=new Date(to);end.setHours(0,0,0,0);
while(cur<=end){out.push(new Date(cur));cur.setDate(cur.getDate()+1);}
return out;
}
function dailyTotal(entries,date,type){
return entries.filter(e=>e.type===type&&occursOn(e,date)).reduce((s,e)=>{
if(e.recur==="Variable"){const mk=`${date.getFullYear()}-${pad(date.getMonth()+1)}`;return s+varActual(e,mk);}
return s+e.amount;
},0);
}

function inferSplitCategory(label,isLiability){
if(isLiability)return 'debt';
const l=(label||'').toLowerCase();
if(l.includes('home value')||l.includes('house value'))return 'valuable_liability';
if(l.includes('kiwisaver')||l.includes('etf')||l.includes('sharesies'))return 'freedom_fund';
if(l.includes('emergency fund'))return 'cash';
return '';
}
function debtGlow(rate,threshold=6){
const r=Number(rate)||0;
const th=Number(threshold)||6;
if(r<=th)return null;
const intensity=Math.min(1,(r-th)/6);
const blur=3+intensity*7;
const opacity=0.35+intensity*0.55;
return{boxShadow:`0 0 ${blur.toFixed(0)}px rgba(251,113,133,${opacity.toFixed(2)})`,background:`rgba(251,113,133,${(0.04+intensity*0.08).toFixed(3)})`};
}
function inflationMultiplier(fromDate,toDate,inflationHistory,fallbackPct){
let multiplier=1;
let cursor=new Date(fromDate);
while(cursor<toDate){
const year=cursor.getFullYear();
const yearEnd=new Date(year+1,0,1);
const segmentEnd=yearEnd<toDate?yearEnd:toDate;
const daysInSegment=(segmentEnd-cursor)/86400000;
const daysInYear=(new Date(year+1,0,1)-new Date(year,0,1))/86400000;
const yearFraction=daysInSegment/daysInYear;
const override=inflationHistory[year];
const rate=(override!=null&&override!==''?Number(override):fallbackPct)/100;
multiplier*=Math.pow(1+rate,yearFraction);
cursor=segmentEnd;
}
return multiplier;
}
// ── MORTGAGE ENGINE ──────────────────────────────────────────
// NZ-style: repayments on a fixed cadence (weekly/fortnightly/monthly), interest
// accrued daily (balance × rate ÷ 365 × days), repayment amount set by the bank.
const PAY_FREQS={weekly:{ppy:52,days:7,adj:"Weekly",noun:"week"},fortnightly:{ppy:26,days:14,adj:"Fortnightly",noun:"fortnight"},monthly:{ppy:12,days:null,adj:"Monthly",noun:"month"}};
const PERIOD_PPY={weekly:52,fortnightly:26,monthly:12,yearly:1};
const MORTGAGE_CAP_YEARS=50;
const DAY_MS=86400000;
const payFreq=f=>PAY_FREQS[f]?f:"fortnightly";
const daysBetween=(a,b)=>Math.round((b-a)/DAY_MS);
const addDaysKey=(key,n)=>{const d=parseDt(key);d.setDate(d.getDate()+n);return dateKey(d);};
function addPayPeriods(anchor,freq,n){
const f=payFreq(freq);const d=new Date(anchor);
if(f==="monthly"){const day=anchor.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return d;}
d.setDate(d.getDate()+n*PAY_FREQS[f].days);return d;
}
const periodRate=(annualRate,freq)=>(Number(annualRate)||0)/100*(payFreq(freq)==="monthly"?365/12:PAY_FREQS[payFreq(freq)].days)/365;
function annuityPayment(balance,annualRate,freq,n){
if(!(balance>0))return 0;if(!(n>0))return balance;
const r=periodRate(annualRate,freq);if(r<=0)return balance/n;
return balance*r/(1-Math.pow(1+r,-n));
}
// Number of payment dates from firstDate (inclusive) up to endDate (inclusive).
function countPayments(firstDate,freq,endDate){
if(firstDate>endDate)return 0;
const f=payFreq(freq);
if(f!=="monthly")return Math.floor(daysBetween(firstDate,endDate)/PAY_FREQS[f].days)+1;
let n=0;while(n<=12*MORTGAGE_CAP_YEARS&&addPayPeriods(firstDate,f,n)<=endDate)n++;return n;
}
// Rate changes / lump sums are stored as {date}; legacy entries used a month offset from loan start.
function mortgageEventDate(ev,loanStart){if(ev&&ev.date)return parseDt(ev.date);const d=new Date(loanStart);d.setMonth(d.getMonth()+(Number(ev&&ev.month)||0));return d;}
function loanEndDate(loanCfg){const d=parseDt(loanCfg.startDate);d.setMonth(d.getMonth()+Math.round((Number(loanCfg.termYears)||0)*12));return d;}
// One engine for past and forward schedules. Steps payment date by payment date from firstPayment;
// interest accrues daily from accrueFrom, piecewise across rate changes and lump sums.
// At a rate change: atRefix 'keepEndDate' recalculates the repayment to finish by endDate,
// 'keepRepayment' keeps it and lets the term move. Stops at zero or after 50 years.
// Offset: interest is charged on max(0, balance − offset). The offset balance stays constant unless
// offsetMonthly is set (change per month from offsetFrom).
function runMortgageSchedule({balance,annualRate,repayment,extra=0,freq,firstPayment,accrueFrom,endDate,atRefix="keepEndDate",rateChanges=[],lumpSums=[],offset=0,offsetMonthly=0,offsetFrom=null}){
const f=payFreq(freq),out=[];
let bal=Math.max(0,Number(balance)||0),rate=Number(annualRate)||0,pmt=Math.max(0,Number(repayment)||0);
const ext=Math.max(0,Number(extra)||0);
if(bal<=0.005||!firstPayment)return out;
const events=[
...rateChanges.map(r=>({t:r.date.getTime(),type:"rate",rate:Number(r.rate)})).filter(e=>isFinite(e.rate)),
...lumpSums.map(l=>({t:l.date.getTime(),type:"lump",amount:Math.max(0,Number(l.amount)||0)})).filter(e=>e.amount>0),
].sort((a,b)=>a.t-b.t||(a.type==="rate"?-1:1));
const from=(accrueFrom||firstPayment).getTime();
let ei=0;while(ei<events.length&&events[ei].t<from)ei++;
const capEnd=new Date(firstPayment);capEnd.setFullYear(capEnd.getFullYear()+MORTGAGE_CAP_YEARS);
let cursor=from;
const offFromT=(offsetFrom||accrueFrom||firstPayment).getTime();
const offAt=t=>Math.max(0,(Number(offset)||0)+(Number(offsetMonthly)||0)*Math.max(0,(t-offFromT)/(DAY_MS*30.4375)));
const charged=t=>Math.max(0,bal-offAt(t));
for(let k=0;;k++){
const d=addPayPeriods(firstPayment,f,k);if(d>capEnd)break;
const dt=d.getTime();let interest=0,lump=0,refixed=false;
while(ei<events.length&&events[ei].t<=dt){
const ev=events[ei++];
interest+=charged(cursor)*rate/100/365*Math.max(0,daysBetween(cursor,ev.t));cursor=Math.max(cursor,ev.t);
if(ev.type==="rate"){rate=ev.rate;refixed=true;}else{const a=Math.min(ev.amount,bal);bal-=a;lump+=a;}
}
interest+=charged(cursor)*rate/100/365*Math.max(0,daysBetween(cursor,dt));cursor=dt;
if(refixed&&atRefix!=="keepRepayment"){const n=countPayments(d,f,endDate);if(n>0)pmt=annuityPayment(bal,rate,f,n);}
const due=bal+interest;
const paid=Math.min(pmt+ext,due);
if(paid<=interest&&due>paid+0.005)break; // repayment no longer covers interest
const principal=paid-interest;
bal=Math.max(0,bal-principal);
out.push({date:d,payment:paid,interest,principal,lump,balance:bal<=0.005?0:bal,rate,repayment:pmt});
if(bal<=0.005)break;
}
return out;
}
// Repayment from the last 3 Debt Repayments: the amount seen most often; with no repeat, ignore
// one-off amounts more than 10% away from the rest (lump sums).
function detectRepayment(transactions,accountId){
if(!accountId)return null;
const reps=transactions.filter(t=>t.account===accountId&&(t.isDebtRepayment||t.ledgerlyCategory==="Debt Repayment")).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
if(!reps.length)return null;
const amts=reps.map(t=>Math.round(Math.abs(t.amount)*100)/100);
const counts={};amts.forEach(a=>{counts[a]=(counts[a]||0)+1;});
const[modeAmt,modeCount]=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
let amount;
if(modeCount>=2)amount=Number(modeAmt);
else{const sorted=[...amts].sort((a,b)=>a-b);const med=sorted[Math.floor((sorted.length-1)/2)];const kept=amts.filter(a=>med>0&&Math.abs(a-med)/med<=0.1);amount=kept.length?kept[0]:med;}
if(!(amount>0))return null;
const last=reps.find(t=>Math.abs(Math.abs(t.amount)-amount)/amount<=0.1)||reps[0];
return{amount,lastDate:last.date};
}
// Offset balance for a portion: linked Akahu offset accounts plus any manual amount.
function offsetBalanceOf(p,akahuBalances=[]){
const linked=(p.offsetAccountIds||[]).reduce((s,id)=>{const a=akahuBalances.find(b=>b.id===id);return s+(a&&a.balance>0?a.balance:0);},0);
const stored=(p.offsetAccountIds||[]).length&&!akahuBalances.length?Number(p.offsetLiveBalance)||0:linked;
return Math.max(0,stored+(Number(p.offsetManual)||0));
}
function portionTodayState(p,loanCfg,transactions=[],akahuBalances=[]){
const share=p.shareOfAccount!=null?Number(p.shareOfAccount)||1:1; // set when a portion was split from a linked account
const freq=payFreq(loanCfg.paymentFrequency);const atRefix=loanCfg.atRefix==="keepRepayment"?"keepRepayment":"keepEndDate";
const start=parseDt(loanCfg.startDate);const today=parseDt(todayStr);const endDate=loanEndDate(loanCfg);
const principal=Number(p.principal)||0,rate0=Number(p.annualRate)||0;
const rateChanges=(p.rateChanges||[]).map(rc=>({...rc,date:mortgageEventDate(rc,start),rate:Number(rc.rate)})).filter(rc=>rc.rate>=0&&isFinite(rc.rate)).sort((a,b)=>a.date-b.date);
const lumpSums=(p.lumpSums||[]).map(l=>({...l,date:mortgageEventDate(l,start),amount:Number(l.amount)||0})).filter(l=>l.amount>0).sort((a,b)=>a.date-b.date);
const firstFromStart=addPayPeriods(start,freq,1);
const originalRepayment=annuityPayment(principal,rate0,freq,countPayments(firstFromStart,freq,endDate));
const pastSchedule=runMortgageSchedule({balance:principal,annualRate:rate0,repayment:originalRepayment,freq,firstPayment:firstFromStart,accrueFrom:start,endDate,atRefix,rateChanges,lumpSums});
const toDate=pastSchedule.filter(e=>e.date<=today);
const scheduledBalance=toDate.length?toDate[toDate.length-1].balance:principal;
const balance=(p.akahuAccountId&&p.liveBalance!=null)?(Number(p.liveBalance)||0)*share:scheduledBalance;
let currentRate=rate0;rateChanges.forEach(rc=>{if(rc.date<=today)currentRate=rc.rate;});
const detected=detectRepayment(transactions,p.akahuAccountId);
// Next payment date: last detected repayment + period, else loan start + n periods.
const anchor=detected?parseDt(detected.lastDate):start;
let k=1;while(k<20000&&addPayPeriods(anchor,freq,k)<=today)k++;
const nextPaymentDate=addPayPeriods(anchor,freq,k),lastPaymentDate=addPayPeriods(anchor,freq,k-1);
const remainingPayments=countPayments(nextPaymentDate,freq,endDate);
const override=Number(p.repaymentOverride);
let repayment,repaymentSource;
if(p.repaymentOverride!=null&&String(p.repaymentOverride).trim()!==""&&override>0){repayment=override;repaymentSource="manual";}
else if(detected){repayment=detected.amount*share;repaymentSource="detected";}
else{repayment=annuityPayment(balance,currentRate,freq,Math.max(1,remainingPayments));repaymentSource="calculated";}
return{balance,currentRate,repayment,repaymentSource,scheduledPayment:repayment,freq,atRefix,endDate,nextPaymentDate,lastPaymentDate,remainingPayments,
rateChanges,lumpSums,futureRateChanges:rateChanges.filter(rc=>rc.date>today),futureLumpSums:lumpSums.filter(l=>l.date>today),pastSchedule,scheduledBalance,
offsetBalance:offsetBalanceOf(p,akahuBalances),offsetMonthly:Number(p.offsetMonthlyChange)||0};
}
function buildForwardSchedule(state,extraPerPayment=0,lumpNow=0,rateChangesOverride=null,opts={}){
return runMortgageSchedule({balance:Math.max(0,state.balance-(Number(lumpNow)||0)),annualRate:state.currentRate,repayment:state.repayment,extra:extraPerPayment,freq:state.freq,
firstPayment:state.nextPaymentDate,accrueFrom:state.lastPaymentDate,endDate:state.endDate,atRefix:opts.atRefix||state.atRefix,rateChanges:rateChangesOverride||state.futureRateChanges,lumpSums:state.futureLumpSums,
offset:opts.noOffset?0:state.offsetBalance,offsetMonthly:opts.noOffset?0:state.offsetMonthly,offsetFrom:parseDt(todayStr)});
}
// Stress test: +bump% from the next refix (next entered rate change, else fixedUntil, else next payment).
function stressRateChanges(state,fixedUntil,bump=1){
const today=parseDt(todayStr);
if(state.futureRateChanges.length)return state.futureRateChanges.map(rc=>({...rc,rate:rc.rate+bump}));
const fu=fixedUntil?parseDt(fixedUntil):null;
return[{date:fu&&fu>today?fu:state.nextPaymentDate,rate:state.currentRate+bump}];
}
function aggregateSchedules(psList){
const totalInterest=psList.reduce((s,ps)=>s+ps.schedule.reduce((ss,m)=>ss+m.interest,0),0);
const paidOffDate=psList.reduce((m,ps)=>{const l=ps.schedule[ps.schedule.length-1];return l&&(!m||l.date>m)?l.date:m;},null);
const repayment=psList.reduce((s,ps)=>s+(ps.repayment||0),0);
const yearsLeft=paidOffDate?Math.max(0,(paidOffDate-parseDt(todayStr))/DAY_MS/365.25):0;
return{totalInterest,paidOffDate,repayment,yearsLeft};
}
// Per-payment repayment converted to a display period (e.g. fortnightly ×26/12 for monthly).
const repaymentPerPeriod=(repayment,freq,periodKey)=>repayment*PAY_FREQS[payFreq(freq)].ppy/(PERIOD_PPY[periodKey]||12);
// Balance at a date across portions: balance after the last payment on/before it, else the start balance.
function balanceAtDate(schedule,startBalance,date){let b=startBalance;for(const e of schedule){if(e.date>date)break;b=e.balance;}return b;}
const monthEnd=(y,m)=>new Date(y,m+1,0);

// ── FI ENGINE (all figures in today's dollars) ────────────────
const DEFAULT_ENDING_CATS=["Mortgage","Debt Repayment"];
const accessibleTotalOf=assets=>assets.filter(a=>a.splitCategory==='freedom_fund'&&!a.isKiwiSaver).reduce((s,a)=>s+num(a.value),0);
const kiwisaverTotalOf=assets=>assets.filter(a=>a.isKiwiSaver).reduce((s,a)=>s+num(a.value),0);
function weightedFeePct(assets){
const ff=assets.filter(a=>a.splitCategory==='freedom_fund'&&a.feeOcf!=null&&a.feeOcf!==''&&num(a.value)>0);
const base=ff.reduce((s,a)=>s+num(a.value),0);
return base>0?ff.reduce((s,a)=>s+num(a.value)*(Number(a.feeOcf)||0),0)/base:0;
}
const isSpendTx=t=>t.ledgerlyType==='expense'&&!t.isSavingsDeposit&&!t.isSinkingFundPayout&&t.fundedFromTreat!=='sinking'&&!SAVINGS_CATS.has(t.ledgerlyCategory);
// Sum matching transactions over the last windowDays, annualised by the days actually covered
// (data may start less than windowDays ago). A long-run figure, so rows marked "Doesn't repeat" stay out.
function txWindowAnnual(transactions,filter,windowDays){
if(!transactions.length)return null;
const today=parseDt(todayStr);
const earliest=transactions.reduce((m,t)=>t.date<m?t.date:m,transactions[0].date);
const days=Math.max(1,Math.min(windowDays,daysBetween(parseDt(earliest),today)));
const from=new Date(today);from.setDate(from.getDate()-windowDays);const fromKey=dateKey(from);
const total=transactions.filter(t=>t.date>fromKey&&t.date<=todayStr&&isRepeating(t)&&filter(t)).reduce((s,t)=>s+Math.abs(t.amount),0);
return{annual:total*365/days,days,total};
}
// The last n full pay cycles the data covers, newest first.
function recentCycles(transactions,n){
if(!transactions.length)return[];
const earliest=transactions.reduce((a,t)=>t.date<a?t.date:a,transactions[0].date);const out=[];
for(let k=1;k<=n;k++){const r=getPeriodRange('fortnightly',-k);if(dateKey(r.start)<earliest)break;const txs=getTransactionsForPeriod(transactions,r);if(txs.length)out.push(txs);}
return out;
}
// What really came in and went out per fortnight over the last six full pay cycles, without rows marked
// "Doesn't repeat". null with fewer than three cycles: use the budget instead.
function recentActuals(transactions){
const cycles=recentCycles(transactions,6);if(cycles.length<3)return null;
const rates=cycles.map(txs=>{const keep=txs.filter(isRepeating);const s=f=>keep.filter(f).reduce((a,t)=>a+Math.abs(t.amount),0);return{income:s(isIncomeTx),trueExp:s(isTrueExpTx),saved:s(isSavingsRow)};});
const avg=k=>rates.reduce((a,r)=>a+r[k],0)/rates.length;
return{income:avg('income'),trueExp:avg('trueExp'),saved:avg('saved'),cycles:cycles.length};
}
const PER_MONTH=30.44/14; // fortnights in a month
const BILL_PER_YEAR={Weekly:52,Fortnightly:26,Monthly:12,Quarterly:4,Yearly:1};
// Sinking funds that save for a repeating bill but are under a year old: their deposits so far say little
// about a year, so use the bill's yearly cost. Funds for costs that end before FI don't matter here.
function youngBillFunds(transactions,payments,accountMap,ending){
const today=parseDt(todayStr),out=[];
Object.entries(accountMap||{}).forEach(([id,cfg])=>{
if(cfg.treat!=='sinking')return;
const bills=(payments||[]).filter(p=>p.akahuAccountId===id&&BILL_PER_YEAR[p.recur]);if(!bills.length)return;
const deposits=transactions.filter(t=>t.account===id&&t.isSinkingFundDeposit);if(!deposits.length)return;
if(deposits.some(t=>ending.has(t.ledgerlyCategory)))return;
const first=deposits.reduce((m,t)=>t.date<m?t.date:m,deposits[0].date);
if(daysBetween(parseDt(first),today)>=365)return;
out.push({id,name:cfg.name,yearly:bills.reduce((s,p)=>s+(Number(p.amount)||0)*BILL_PER_YEAR[p.recur],0)});
});
return out;
}
function lifelongSpending(transactions,entries,endingCats,payments=[],accountMap={}){
const ending=new Set(endingCats);
if(transactions.length){
const funds=youngBillFunds(transactions,payments,accountMap,ending);const byBill=new Set(funds.map(f=>f.id));
const keep=txWindowAnnual(transactions,t=>isSpendTx(t)&&!ending.has(t.ledgerlyCategory)&&!(t.isSinkingFundDeposit&&byBill.has(t.account)),365);
if(keep&&keep.total>0){const ex=txWindowAnnual(transactions,t=>isSpendTx(t)&&ending.has(t.ledgerlyCategory),365);return{annual:keep.annual+funds.reduce((s,f)=>s+f.yearly,0),excluded:ex.annual,days:keep.days,source:'transactions',billFunds:funds.map(f=>f.name)};}
}
const base=entries.filter(e=>e.type==='expense'&&e.recur!=='One-off'&&!SAVINGS_CATS.has(e.category));
return{annual:base.filter(e=>!ending.has(e.category)).reduce((s,e)=>s+periodAmt(e,365),0),excluded:base.filter(e=>ending.has(e.category)).reduce((s,e)=>s+periodAmt(e,365),0),days:null,source:'budget'};
}
function accessibleContribution(transactions,entries,override){
if(override!=null&&String(override).trim()!==''&&isFinite(Number(override)))return{annual:Math.max(0,Number(override)),source:'override'};
if(transactions.length){
const put=txWindowAnnual(transactions,t=>INVEST_CATS.has(t.ledgerlyCategory),365);
if(put&&put.total>0){const out=txWindowAnnual(transactions,t=>t.ledgerlyType==='income'&&t.ledgerlyCategory==='Investment withdrawal',365);return{annual:Math.max(0,put.annual-out.annual),days:put.days,withdrawn:out.annual,source:'transactions'};}
}
return{annual:entries.filter(e=>e.type==='expense'&&e.recur!=='One-off'&&INVEST_CATS.has(e.category)).reduce((s,e)=>s+periodAmt(e,365),0),source:'budget'};
}
const realReturnOf=({nominalPct,feePct,taxDragPct,inflationPct})=>(1+nominalPct/100-feePct/100-taxDragPct/100)/(1+inflationPct/100)-1;
// Accessible money needed at age A, given KiwiSaver balance K at that age (no contributions after FI).
function fiRequirement({age,K,spend,nzSuper,other,wr,r,superAge,mortgage=0,customTarget=0}){
const post=wr>0?Math.max(0,spend-nzSuper-other)/wr:0;
if(customTarget>0)return{need:customTarget+mortgage,bridge:0,post,K65:K,N:Math.max(0,superAge-age),custom:true};
if(age>=superAge)return{need:Math.max(0,post-K)+mortgage,bridge:0,post,K65:K,N:0};
const N=superAge-age,g=Math.pow(1+r,N);
const bridge=Math.max(0,spend-other)*(Math.abs(r)<1e-9?N:(1-1/g)/r); // end-of-year withdrawals
const K65=K*g;
return{need:bridge+Math.max(0,post-K65)/g+mortgage,bridge,post,K65,N};
}
// Annual steps from today: Freedom date = first year accessible ≥ accessible needed. Cap at age 100.
function freedomPath(p,cA,cK){
let a=p.accessible0,k=p.ks0;const path=[];
for(let i=0;p.age0+i<=100;i++){
const age=p.age0+i;
const req=fiRequirement({...p,age,K:k,mortgage:p.mortgageAt(i)});
path.push({i,age,accessible:a,ks:k,need:req.need});
if(a>=req.need){
// Show a few more years after the crossing, growth only (contributions stop at the Freedom date).
let a2=a,k2=k;for(let j=1;j<=5&&age+j<=100;j++){a2*=(1+p.r);k2*=(1+p.r);path.push({i:i+j,age:age+j,accessible:a2,ks:k2,need:fiRequirement({...p,age:age+j,K:k2,mortgage:p.mortgageAt(i+j)}).need,after:true});}
return{reached:true,years:i,age,accessible:a,ks:k,req,path};
}
a=a*(1+p.r)+cA;k=k*(1+p.r)+cK;
}
return{reached:false,path};
}
// KiwiSaver at NZ Super age: contributions stop at the Freedom date or that age, whichever is first.
function kiwisaverAtSuper(p,cK,freedomYears){
let k=p.ks0;const N=Math.max(0,p.superAge-p.age0);
for(let i=0;i<N;i++)k=k*(1+p.r)+(freedomYears==null||i<freedomYears?cK:0);
return k;
}
// Coast FI: accessible balance today that, with no contributions at all, meets the requirement at targetAge.
function coastFI(p,targetAge){
if(!(targetAge>p.age0))return null;
const T=targetAge-p.age0,g=Math.pow(1+p.r,T);
const req=fiRequirement({...p,age:targetAge,K:p.ks0*g,mortgage:p.mortgageAt(T)});
let lo=0,hi=Math.max(1,req.need);while(hi*g<req.need)hi*=2;
for(let it=0;it<80;it++){const mid=(lo+hi)/2;if(mid*g>=req.need)hi=mid;else lo=mid;}
const coastNumber=hi;
return{targetAge,coastNumber,needAtTarget:req.need,pct:coastNumber>0?Math.min(100,p.accessible0/coastNumber*100):100,reached:p.accessible0>=coastNumber,gap:Math.max(0,coastNumber-p.accessible0)};
}
// Mortgage balance N years from today, from the mortgage engine, deflated to today's dollars.
function mortgageBalanceFn(portions,loanCfg,transactions,inflationPct,akahuBalances=[]){
if(!portions||!portions.length)return()=>0;
const scheds=portions.map(p=>{const st=portionTodayState(p,loanCfg,transactions,akahuBalances);return{schedule:buildForwardSchedule(st),start:st.balance};});
const today=parseDt(todayStr);
return years=>{const d=new Date(today);d.setFullYear(d.getFullYear()+years);return scheds.reduce((s,x)=>s+balanceAtDate(x.schedule,x.start,d),0)/Math.pow(1+inflationPct/100,years);};
}
const cfgNum=(v,dflt)=>{if(v==null||String(v).trim()==='')return dflt;const n=Number(plainNum(v));return isFinite(n)?n:dflt;};
// The one text for a Freedom date, used by the Overview line and the monthly review.
const freedomDateLabel=plan=>!plan||!plan.ready?null:plan.result.reached?`${plan.freedomYear} (age ${fmtN(plan.result.age)})`:'not reached at current rate';
function buildFreedomPlan({assets,entries,transactions,freedomMapCfg,retirementCfg,kiwisaverCfg,mortgagePortions,mortgageLoanCfg,akahuBalances=[],upcomingPayments=[],accountMap={}}){
const endingCategories=retirementCfg.endingCategories??DEFAULT_ENDING_CATS;
const spending=lifelongSpending(transactions,entries,endingCategories,upcomingPayments,accountMap);
const custom=retirementCfg.useCustomTarget&&Number(retirementCfg.customTarget)>0?Number(retirementCfg.customTarget):0;
const nominalPct=cfgNum(retirementCfg.nominalReturn,7),inflationPct=cfgNum(retirementCfg.inflationRate,2.5),taxDragPct=cfgNum(retirementCfg.taxDragPct,1.4),feePct=weightedFeePct(assets);
const r=realReturnOf({nominalPct,feePct,taxDragPct,inflationPct});
const contrib=accessibleContribution(transactions,entries,retirementCfg.accessibleContributionOverride);
const ksAnnual=ksPerPay(kiwisaverCfg).total*(KS_PAYS_PER_YEAR[kiwisaverCfg&&kiwisaverCfg.payFrequency]||26);
const clearMortgage=(retirementCfg.mortgageAtFI??'clear')==='clear';
const mortgageAt=clearMortgage?mortgageBalanceFn(mortgagePortions,mortgageLoanCfg,transactions,inflationPct,akahuBalances):()=>0;
const age0=cfgNum(freedomMapCfg.currentAge,0);
const p={age0,superAge:cfgNum(freedomMapCfg.superAge,65),spend:spending.annual,nzSuper:cfgNum(retirementCfg.nzSuperAnnual,0),other:cfgNum(retirementCfg.otherRetirementIncome,0),
wr:Number(retirementCfg.withdrawalRate)||0.035,r,customTarget:custom,accessible0:accessibleTotalOf(assets),ks0:kiwisaverTotalOf(assets),mortgageAt};
const base={p,spending,endingCategories,contrib,ksAnnual,nominalPct,inflationPct,taxDragPct,feePct,r,clearMortgage,ready:age0>0};
if(!base.ready)return base;
const result=freedomPath(p,contrib.annual,ksAnnual);
const sens=freedomPath(p,contrib.annual+100*26,ksAnnual);
const ksAtSuper=kiwisaverAtSuper(p,ksAnnual,result.reached?result.years:null);
const needNow=fiRequirement({...p,age:age0,K:p.ks0,mortgage:mortgageAt(0)}).need;
const thisYear=parseDt(todayStr).getFullYear();
return{...base,result,sens,needNow,ksAtSuper,freedomYear:result.reached?thisYear+result.years:null,coast:coastFI(p,cfgNum(freedomMapCfg.targetAge,0))};
}

// ── LOAN REPAYMENT HISTORY ──
// Every repayment on each loan since it started, split into interest and principal. Walks the payment
// dates in order with a running balance, so interest is on what was owing at the time, and never charges
// one repayment more than one payment period. A payment date with no stored repayment (deleted, or never
// synced) gets an estimate at the loan's usual repayment, marked est. For a loan with a live balance, the
// estimates are scaled so all principal adds up to what has really been repaid. Creates no transactions.
function loanRepaymentHistory(portions,loanCfg,transactions,akahuBalances=[]){
const out=[];const start=parseDt(loanCfg.startDate),today=parseDt(todayStr);
portions.forEach(p=>{
const principal=Number(p.principal)||0;if(principal<=0)return;
const st=portionTodayState(p,loanCfg,transactions,akahuBalances);
const share=p.shareOfAccount!=null?Number(p.shareOfAccount)||1:1;
const periodDays=PAY_FREQS[st.freq].days||31;
const events=(p.akahuAccountId?transactions.filter(t=>t.isDebtRepayment&&t.account===p.akahuAccountId&&t.date>=loanCfg.startDate):[]).map(t=>({date:parseDt(t.date),amount:Math.abs(t.amount)*share,est:false,oneOff:t.oneOff}));
if(st.repayment>0){
let k=0;while(k<20000&&addPayPeriods(st.nextPaymentDate,st.freq,-(k+1))>start)k++; // first payment on the cadence after the start
const taken=new Set();
for(;k>=0;k--){
const due=addPayPeriods(st.nextPaymentDate,st.freq,-k);if(due>today)break;
let hit=-1;events.forEach((e,i)=>{if(e.est||taken.has(i))return;const gap=Math.abs(daysBetween(e.date,due));if(gap<=periodDays/2&&(hit<0||gap<Math.abs(daysBetween(events[hit].date,due))))hit=i;});
if(hit>=0)taken.add(hit);else events.push({date:due,amount:st.repayment,est:true});
}
}
st.lumpSums.filter(l=>l.date>=start&&l.date<=today).forEach(l=>{if(!events.some(e=>!e.est&&Math.abs(e.amount-l.amount)<0.01&&Math.abs(daysBetween(e.date,l.date))<=3))events.push({date:l.date,amount:l.amount,est:true});});
events.sort((a,b)=>a.date-b.date);
let bal=principal,prev=start;const rows=[];
events.forEach(e=>{
let rate=Number(p.annualRate)||0;st.rateChanges.forEach(rc=>{if(rc.date<e.date)rate=rc.rate;});
const days=Math.min(periodDays,Math.max(0,daysBetween(prev,e.date)));
const interest=Math.min(e.amount,bal*rate/100/365*days);
const paid=Math.min(bal,e.amount-interest);bal-=paid;prev=e.date;
rows.push({date:dateKey(e.date),account:p.akahuAccountId||null,portionId:p.id,amount:e.amount,interest,principal:paid,est:e.est,oneOff:e.oneOff});
});
if(p.akahuAccountId&&p.liveBalance!=null){
const sum=est=>rows.filter(r=>r.est===est).reduce((a,r)=>a+r.principal,0);
const estTotal=sum(true),f=estTotal>0?Math.max(0,principal-st.balance-sum(false))/estTotal:0;
rows.forEach(r=>{if(r.est){r.principal*=f;r.interest=r.amount-r.principal;}});
}
out.push(...rows);
});
return out;
}
// Add a loan's earlier repayments from the bank. Only rows not already stored; each is paired with the
// sinking-fund payout that made it, or else kept out of spending all the same.
function addLoanHistory(stored,items,accounts){
const have=new Set(stored.map(t=>t.id)),mine=new Set(accounts);
const rows=items.filter(t=>mine.has(t.account)&&t.amount>0&&!have.has(t.id)).map(({migratedFrom,...t})=>({...t,date:localDateFromTimestamp(t.timestamp||t.date)||t.date,ledgerlyType:'expense',ledgerlyCategory:'Debt Repayment',isDebtRepayment:true,needsReview:false}))
.filter(t=>!stored.some(s=>s.account===t.account&&s.amount===t.amount&&Math.abs(daysBetween(parseDt(s.date),parseDt(t.date)))<=3));
if(!rows.length)return stored;
const added=new Set(rows.map(t=>t.id));const all=[...stored,...rows];
return applySinkingLoanLinks(all,matchSinkingLoanPairs(all)).map(t=>added.has(t.id)&&!t.linkedPayoutId?{...t,fundedFromTreat:'sinking',linkedPayoutId:'loan-history'}:t);
}
// ── RATES FOR ANY DATE RANGE (same filters as the Overview in Actuals mode) ──
// The one definition of each rate. Freedom Rate counts KiwiSaver in the numerator and grosses up
// the denominator (take-home + KiwiSaver); Savings Rate is on take-home income.
const savingsRateOf=({savings,income})=>income>0?Math.min(100,savings/income*100):null;
const freedomRateOf=({investments,kiwisaver,income})=>income+kiwisaver>0?Math.min(100,(investments+kiwisaver)/(income+kiwisaver)*100):null;
function ratesForRange({start,end},{transactions=[],kiwisaverCfg=null,repaymentSplits=[],homeEquityEstimates:heEst=[]}={}){
const sk=dateKey(start),ek=dateKey(end);
const txs=transactions.filter(t=>t.date>=sk&&t.date<=ek);
const sum=f=>txs.filter(f).reduce((s,t)=>s+Math.abs(t.amount),0);
const income=sum(t=>isIncomeTx(t));
const kiwisaver=ksForPeriod(kiwisaverCfg,{actuals:true,txs}).total;
const trueExpenses=sum(isTrueExpTx);
const savings=sum(t=>isSavingsRow(t)&&!INVEST_CATS.has(t.ledgerlyCategory));
const investments=sum(t=>INVEST_CATS.has(t.ledgerlyCategory));
const homeEquityEstimated=heEst.filter(r=>r.date>=sk&&r.date<=ek).reduce((s,r)=>s+r.principal,0);
const homeEquity=repaymentSplits.filter(r=>r.date>=sk&&r.date<=ek).reduce((s,r)=>s+r.principal,0)+homeEquityEstimated;
const pct=(n,d)=>d>0?n/d*100:null;
return{start,end,txCount:txs.length,income,kiwisaver,trueExpenses,savings,investments,homeEquity,homeEquityEst:homeEquityEstimated>0,
savingsRate:savingsRateOf({savings,income}),
freedomRate:freedomRateOf({investments,kiwisaver,income}),
homeEquityRate:pct(homeEquity,income),
expenseRatio:pct(trueExpenses,income)};
}
// Calendar month m of year y (month may be out of range; Date normalises). Ends today if in progress.
function monthRange(y,m){
const start=new Date(y,m,1),fullEnd=new Date(y,m+1,0);
const t=parseDt(todayStr);
return{start,end:fullEnd>t?t:fullEnd,fullEnd,inProgress:fullEnd>t};
}
const monthKeyOf=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}`;
const MON_LONG=["January","February","March","April","May","June","July","August","September","October","November","December"];
// ── RECURRING CHARGES ──
const RECUR_BUCKETS=[{label:'Weekly',days:7,slack:2,perYear:52,min:4},{label:'Fortnightly',days:14,slack:3,perYear:26,min:4},{label:'Monthly',days:30.44,slack:5,perYear:12,min:3},{label:'Every 2 months',days:60.9,slack:9,perYear:6,min:3},{label:'Quarterly',days:91.3,slack:10,perYear:4,min:3},{label:'Yearly',days:365.25,slack:15,perYear:1,min:3}];
// Regular shopping isn't a subscription, however regular it is (supermarkets, fuel and transport, cafés), and nor is saving.
const NOT_RECURRING_CATS=new Set(['Groceries','Transport','Eating & Drinking Out',...SAVINGS_CATS]);
// One merchant's payments split into separate charges by amount. A payment joins the charge whose current
// price is nearest, within 30% (a price change), or is about twice it (a catch-up).
function splitByAmount(txs){
const streams=[];
[...txs].sort((a,b)=>a.date.localeCompare(b.date)).forEach(t=>{
const amt=Math.abs(t.amount);if(!amt)return;
const near=streams.map(s=>({s,d:Math.abs(amt-s.price)/s.price})).filter(x=>x.d<=0.3).sort((a,b)=>a.d-b.d)[0];
if(near){const s=near.s;if(near.d>0.1){s.steps++;s.atPrice=[];}s.price=amt;s.atPrice.push(amt);s.items.push(t);return;}
const twice=streams.find(s=>Math.abs(amt-2*s.price)<=0.05*2*s.price);
if(twice){twice.items.push(t);twice.doubles++;return;}
streams.push({first:amt,price:amt,atPrice:[amt],steps:0,doubles:0,items:[t]});
});
return streams;
}
const normaliseDesc=d=>(d||'').toUpperCase().replace(/\b\d{1,4}[\/\-.]\d{1,2}([\/\-.]\d{2,4})?\b/g,' ').replace(/\d+/g,' ').replace(/\s+/g,' ').trim();
function detectRecurring(transactions,dismissed=[]){
const skip=t=>t.ledgerlyType!=='expense'||t.isSavingsDeposit||t.isSinkingFundDeposit||t.isSinkingFundPayout||t.isDebtRepayment||(t.type||'').toUpperCase()==='TRANSFER';
const groups={};
transactions.forEach(t=>{
if(skip(t)||NOT_RECURRING_CATS.has(t.ledgerlyCategory))return;
const key=t.merchant&&t.merchant.trim()?`m:${t.merchant.trim().toLowerCase()}`:`d:${normaliseDesc(t.description)}`;
if(key==='d:')return;
(groups[key]=groups[key]||{key,name:t.merchant&&t.merchant.trim()?t.merchant.trim():normaliseDesc(t.description),txs:[]}).txs.push(t);
});
const today=parseDt(todayStr);
const median=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2;};
const out=[];
Object.values(groups).forEach(g=>{
if(g.txs.length<3||dismissed.includes(g.key))return;
splitByAmount(g.txs).forEach(s=>{
const key=`${g.key}#${s.first}`;if(dismissed.includes(key))return;
const recent=s.items.slice(-13),n=recent.length; // judge on the last dozen gaps
if(s.steps>Math.max(1,Math.floor(s.items.length/10)))return; // the amount keeps moving: usage, not a fixed charge
const gaps=recent.slice(1).map((t,i)=>daysBetween(parseDt(recent[i].date),parseDt(t.date)));
const last=recent[n-1],since=daysBetween(parseDt(last.date),today),span=daysBetween(parseDt(recent[0].date),parseDt(last.date));
let best=null;
RECUR_BUCKETS.forEach(b=>{
if(n<b.min||since>2*b.days+b.slack)return; // more than one missed: lapsed
const onTime=gaps.filter(d=>Math.abs(d-b.days)<=b.slack).length/gaps.length;
if(onTime<(n<=3?1:0.6))return; // a few can be late, missed or doubled up
const made=(n+s.doubles-1)/(span/b.days);if(made<0.7||made>1.35)return;
if(!best||onTime>best.onTime)best={...b,onTime};
});
if(!best)return;
const amount=Math.round(median(s.atPrice)*100)/100;
out.push({key,name:g.name,frequency:best.label,amount,annual:amount*best.perYear,lastDate:last.date,count:s.items.length,category:last.ledgerlyCategory});
});
});
return out.sort((a,b)=>b.annual-a.annual);
}

// ── CSS ────────────────────────────────────────────────────────
const CSS=`
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=DM+Serif+Display&family=JetBrains+Mono:wght@400;600;700&display=swap');
*{box-sizing:border-box;margin:0;padding:0;}
html,body{background:#0a0f1e;overscroll-behavior:none;}
input,select,textarea{outline:none;font-size:16px!important;}
.fi,.fi-16{font-size:16px;}
input[type="date"]{-webkit-appearance:none;appearance:none;max-width:100%;min-width:0;}
input[type="date"]::-webkit-calendar-picker-indicator{filter:invert(.5);}
input[type="range"]{accent-color:#6ee7b7;}
.bnav{position:fixed;bottom:0;left:0;right:0;background:#0f172a;border-top:1px solid #1e293b;display:flex;z-index:100;padding-bottom:env(safe-area-inset-bottom);}
.bnav-btn{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10px 4px 8px;border:none;background:none;cursor:pointer;gap:3px;}
.bnav-btn span{font-size:18px;line-height:1;}
.bnav-btn div{font-size:10px;font-weight:600;font-family:'DM Sans',sans-serif;}
.hscroll{display:flex;overflow-x:auto;-webkit-overflow-scrolling:touch;gap:12px;padding-bottom:8px;scrollbar-width:none;}
.hscroll::-webkit-scrollbar{display:none;}
.hscroll>*{flex-shrink:0;}
.no-scrollbar{scrollbar-width:none;}
.no-scrollbar::-webkit-scrollbar{display:none;}
.card{background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:20px;margin-bottom:20px;}
.fi{background:#1e293b;border:1px solid #334155;border-radius:10px;padding:11px 14px;color:#f1f5f9;font-family:'DM Sans',sans-serif;font-size:16px;width:100%;box-sizing:border-box;}
.fi:focus{border-color:#6ee7b7;}
.tab-btn{background:none;border:none;cursor:pointer;padding:8px 14px;border-radius:8px;font-family:'DM Sans',sans-serif;font-size:13px;font-weight:600;transition:all .2s;white-space:nowrap;color:#64748b;}
.tab-btn.active{background:#1e293b;color:#f1f5f9;}
.period-btn{border:1px solid #1e293b;cursor:pointer;padding:8px 14px;border-radius:8px;font-family:'DM Sans',sans-serif;font-size:12px;font-weight:600;color:#64748b;background:none;white-space:nowrap;}
.period-btn.active{background:rgba(110,231,183,.1);border-color:#6ee7b7;color:#6ee7b7;}
.add-btn{background:linear-gradient(135deg,#6ee7b7,#3b82f6);border:none;border-radius:10px;padding:13px 28px;color:#0a0f1e;font-family:'DM Sans',sans-serif;font-size:14px;font-weight:700;cursor:pointer;}
.tt{display:flex;background:#1e293b;border-radius:10px;padding:4px;gap:4px;}
.tb{flex:1;border:none;border-radius:7px;padding:9px;font-family:'DM Sans',sans-serif;font-size:13px;font-weight:600;cursor:pointer;transition:all .2s;}
.tb.inc{background:rgba(110,231,183,.2);color:#6ee7b7;}
.tb.exp{background:rgba(251,113,133,.2);color:#fb7185;}
.tb.off{background:transparent;color:#475569;}
.rb{border:1px solid #1e293b;cursor:pointer;padding:7px 10px;border-radius:8px;font-family:'DM Sans',sans-serif;font-size:11px;font-weight:600;color:#64748b;background:none;white-space:nowrap;}
.rb.on{background:rgba(110,231,183,.1);border-color:#6ee7b7;color:#6ee7b7;}
.rb.oo{background:rgba(251,191,36,.1);border-color:#fbbf24;color:#fbbf24;}
.cc{background:#0a0f1e;border:1px solid #1e293b;border-radius:12px;padding:14px 12px;cursor:pointer;text-align:center;}
.cc.active{background:rgba(110,231,183,.07);border-color:#6ee7b7;}
`;

// ── SMALL HELPERS ──────────────────────────────────────────────
const Mono=({children,color,size=14})=><span style={{fontFamily:F.sans,fontSize:size,fontWeight:700,color,letterSpacing:"-0.02em"}}>{children}</span>;
const Label=({children,color=C.t3,size=11,mb=4})=><div style={{fontSize:size,color,marginBottom:mb,textTransform:"uppercase",letterSpacing:".07em",fontWeight:700}}>{children}</div>;
const Row=({children,mb=0})=><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:mb}}>{children}</div>;
const Btn=({children,onClick,bg="#1e293b",border="#334155",color=C.t2,style={}})=>(
<button onClick={onClick} style={{background:bg,border:`1px solid ${border}`,borderRadius:8,padding:"6px 12px",color,fontSize:11,fontWeight:600,cursor:"pointer",...style}}>{children}</button>
);
const GradBtn=({children,onClick,style={}})=>(
<button onClick={onClick} style={{background:"linear-gradient(135deg,#6ee7b7,#3b82f6)",border:"none",borderRadius:8,padding:"9px 20px",color:C.bg,fontWeight:700,fontSize:13,cursor:"pointer",width:"100%",...style}}>{children}</button>
);
const StatCard=({label,value,color,sub,subColor=C.t4,note,bg=C.card,border=C.border,labelColor=C.t3})=>(
<div style={{background:bg,border:`1px solid ${border}`,borderRadius:16,padding:"18px 16px",minWidth:155,flexShrink:0}}>
<div style={{fontSize:10,color:labelColor,marginBottom:8,textTransform:"uppercase",letterSpacing:".05em",lineHeight:1.4,whiteSpace:"nowrap"}}>{label}</div>
<Mono color={color} size={14}>{value}</Mono>
{sub&&<div style={{fontSize:10,color:subColor,marginTop:4}}>{sub}</div>}
{note&&note.text&&<div style={{fontSize:10,color:note.color||C.t4,marginTop:4,lineHeight:1.4,whiteSpace:"normal",maxWidth:170}}>{note.text}</div>}
</div>
);

// ── MONEY KEPT ────────────────────────────────────────────────
// Actuals Mode, "Your gap": what's left after spending, savings and investments, the same as Net Balance
// (null when the period has no transactions). "Kept", usual and budget are before savings and investments;
// "usual" is the last six full pay cycles without rows marked "Doesn't repeat".
function MoneyKeptCard({entries,recent,displayPeriod,title,gap,likely,saved,invested,kept,onPick}){
const money=v=>`${v<0?'−':'+'}${fmt(v)}`,tone=v=>v<0?C.red:C.green,cents=v=>Math.round(v*100)/100;
const usual=days=>recent?cents((recent.income-recent.trueExp)*days/14):null;
const budget=days=>cents(entries.filter(e=>e.recur!=="One-off"&&!(e.type!=="income"&&SAVINGS_CATS.has(e.category))).reduce((s,e)=>s+(e.type==="income"?1:-1)*periodAmt(e,days),0));
const fig=(v,size)=><span style={{whiteSpace:"nowrap"}}><Mono color={tone(cents(v))} size={size}>{money(cents(v))}</Mono></span>;
const main=PERIODS.find(p=>p.key===displayPeriod)||PERIODS[1];
const u=usual(main.days),b=budget(main.days);
return(
<div className="card" data-testid="your-gap">
<div style={{fontSize:13,fontWeight:600,color:C.t2,marginBottom:14}}>Your gap <span style={{fontSize:11,color:C.t4}}>· tap to switch</span></div>
<div className="cc active" style={{cursor:"default",padding:"16px 12px",marginBottom:8}}>
<div style={{fontSize:11,color:C.green,fontWeight:700,marginBottom:6}}>{title}</div>
{gap==null?<div style={{fontSize:13,color:C.t3}}>No transactions in this period</div>:<>
{fig(gap,24)}
<div style={{fontSize:11,color:C.t3,marginTop:4}}>left over after saving and investing</div>
{likely!=null&&<div style={{fontSize:12,color:C.t2,marginTop:6}}>likely finish {fig(likely,12)}</div>}
<div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,marginTop:12}}>
{[{l:"Saved",v:saved,c:C.cyan},{l:"Invested",v:invested,c:C.purple}].map(x=>(
<div key={x.l} style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:10,padding:"8px 4px"}}>
<div style={{fontSize:10,color:C.t3,marginBottom:3}}>{x.l}</div>
<Mono color={x.c} size={13}>{fmt(x.v)}</Mono>
</div>))}
</div>
<div style={{borderTop:"1px solid #334155",marginTop:12,paddingTop:10,fontSize:12,color:C.t2}}>Kept in total {fig(kept,12)}</div>
</>}
<div style={{fontSize:11,color:C.t3,marginTop:gap==null?6:4}}>{gap==null?'Usually kept':'usual'}{u==null?': not enough data yet':<> <span style={{color:tone(u),whiteSpace:"nowrap"}}>{money(u)}</span></>} · budget <span style={{color:tone(b),whiteSpace:"nowrap"}}>{money(b)}</span></div>
</div>
<div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:8}}>
{PERIODS.filter(p=>p.key!==main.key).map(p=>{const v=usual(p.days);return(
<div key={p.key} className="cc" onClick={()=>onPick(p.key)} style={{padding:"10px 4px"}}>
<div style={{fontSize:9,color:C.t3,fontWeight:700,marginBottom:4,textTransform:"uppercase",letterSpacing:".05em"}}>{p.label}</div>
{v==null?<div style={{fontSize:10,color:C.t4}}>not enough data yet</div>:<><Mono color={tone(v)} size={12}>{money(v)}</Mono><div style={{fontSize:10,color:C.t4,marginTop:2}}>avg kept</div></>}
</div>);})}
</div>
</div>
);
}

// ── HISTOGRAM ─────────────────────────────────────────────────
function Histogram({entries,displayPeriod,actualsMode=false,syncedTransactions=[]}){
const isYearly=displayPeriod==="yearly";
const isAllYears=displayPeriod==="allyears";
const[catFilter,setCatFilter]=useState("All Expenses");
const[showStacked,setShowStacked]=useState(false);
const[showAvg,setShowAvg]=useState(false);
const[showCumul,setShowCumul]=useState(false);
const[showProj,setShowProj]=useState(false);
const[showBudget,setShowBudget]=useState(false);
const[showAllTimeAvg,setShowAllTimeAvg]=useState(false);
const[showAllTimeTrend,setShowAllTimeTrend]=useState(false);
const[openCat,setOpenCat]=useState(false);
const expCats=Object.keys(CAT_COLORS).filter(c=>EXPENSE_CATS.includes(c));
const allExpEntries=useMemo(()=>entries.filter(e=>e.type==="expense"),[entries]);
// This chart's filters: money leaving your accounts, optionally one category. Budget entries skip
// transfers into savings goals and sinking funds (sinking-fund bills show when they're paid).
const catOk=c=>catFilter==="All Expenses"||c===catFilter;
const txFilter=useCallback(t=>isOutflowTx(t)&&catOk(t.ledgerlyCategory),[catFilter]);
const entryFilter=useCallback(e=>e.type==='expense'&&e.category!=='Savings Goal'&&e.category!=='Sinking Fund'&&catOk(e.category),[catFilter]);
const filteredEntries=useMemo(()=>catFilter==="All Expenses"?allExpEntries:allExpEntries.filter(e=>e.category===catFilter),[allExpEntries,catFilter]);
const stackCats=useMemo(()=>{
const fromEntries=[...new Set(allExpEntries.map(e=>e.category))];
if(!actualsMode)return fromEntries;
const fromTransactions=[...new Set(syncedTransactions.filter(t=>isOutflowTx(t)).map(t=>t.ledgerlyCategory).filter(Boolean))];
return[...new Set([...fromEntries,...fromTransactions])];
},[allExpEntries,actualsMode,syncedTransactions]);
const bars=useMemo(()=>{
const now=new Date();
if(isAllYears){
const earliest=entries.reduce((min,e)=>{const y=parseDt(e.startDate).getFullYear();return y<min?y:min;},now.getFullYear());
const currentYear=now.getFullYear();
const totalYears=Math.max(12,currentYear-earliest+1);
if(actualsMode){
return Array.from({length:totalYears},(_,i)=>{
const y=earliest+i;
const isFuture=y>currentYear;
const bycat={};stackCats.forEach(c=>{bycat[c]=0;});
if(!isFuture){
syncedTransactions.filter(t=>isOutflowTx(t)&&t.date.startsWith(String(y))&&(catFilter==="All Expenses"||t.ledgerlyCategory===catFilter)).forEach(t=>{const c=t.ledgerlyCategory||'Other';bycat[c]=(bycat[c]||0)+Math.abs(t.amount);});
}
const val=Object.values(bycat).reduce((s,v)=>s+v,0);
return{label:String(y),val,bycat,isFuture};
});
}
return Array.from({length:totalYears},(_,i)=>{
const y=earliest+i;
const isFuture=y>currentYear;
const bycat={};stackCats.forEach(c=>{bycat[c]=0;});
if(!isFuture){
const relevantEntries=catFilter==="All Expenses"?allExpEntries:allExpEntries.filter(e=>e.category===catFilter);
datesInRange(new Date(y,0,1),new Date(y,11,31)).forEach(d=>{relevantEntries.filter(e=>occursOn(e,d)).forEach(e=>{bycat[e.category]=(bycat[e.category]||0)+e.amount;});});
}
const val=Object.values(bycat).reduce((s,v)=>s+v,0);
return{label:String(y),val,bycat,isFuture};
});
}
if(isYearly){
if(actualsMode){
return Array.from({length:12},(_,m)=>{
const bycat={};stackCats.forEach(c=>{bycat[c]=0;});
syncedTransactions.filter(t=>isOutflowTx(t)&&(catFilter==="All Expenses"||t.ledgerlyCategory===catFilter)).forEach(t=>{
const td=parseDt(t.date);
if(td.getFullYear()===now.getFullYear()&&td.getMonth()===m){const c=t.ledgerlyCategory||'Other';bycat[c]=(bycat[c]||0)+Math.abs(t.amount);}
});
const val=Object.values(bycat).reduce((s,v)=>s+v,0);
return{label:MON_SHORT[m],val,bycat,isFuture:m>now.getMonth()};
});
}
return Array.from({length:12},(_,m)=>{
const from=new Date(now.getFullYear(),m,1),to=new Date(now.getFullYear(),m+1,0);
const bycat={};stackCats.forEach(c=>{bycat[c]=0;});
datesInRange(from,to).forEach(d=>{allExpEntries.filter(e=>entryFilter(e)&&occursOn(e,d)).forEach(e=>{bycat[e.category]=(bycat[e.category]||0)+e.amount;});});
const val=Object.values(bycat).reduce((s,v)=>s+v,0);
return{label:MON_SHORT[m],val,bycat,isFuture:m>now.getMonth()};
});
}else{
// Whole period on the x-axis; days after today are blank in Actuals, scheduled items in Budget.
const range=getPeriodRange(displayPeriod,0);const t0=parseDt(todayStr);
return Array.from({length:range.length},(_,di)=>{
const d=new Date(range.start);d.setDate(d.getDate()+di);
const isFuture=d>t0;const dStr=dateKey(d);
const bycat={};stackCats.forEach(c=>{bycat[c]=0;});
if(actualsMode){if(!isFuture)syncedTransactions.filter(t=>t.date===dStr&&txFilter(t)).forEach(t=>{const c=t.ledgerlyCategory||'Other';bycat[c]=(bycat[c]||0)+Math.abs(t.amount);});}
else allExpEntries.filter(e=>entryFilter(e)&&occursOn(e,d)).forEach(e=>{bycat[e.category]=(bycat[e.category]||0)+e.amount;});
const val=Object.values(bycat).reduce((s,v)=>s+v,0);
return{label:pad(d.getDate()),val,bycat,isFuture,date:d};
});
}
},[filteredEntries,allExpEntries,displayPeriod,isYearly,stackCats,actualsMode,syncedTransactions,catFilter,txFilter,entryFilter]);

// Average per period: Actuals annualise the last 365 days by the days actually covered.
const avgInfo=useMemo(()=>{
if(isAllYears)return{value:0,days:null};
const pDays=isYearly?365/12:(PERIODS.find(p=>p.key===displayPeriod)?.days||30.44);
if(actualsMode){const w=txWindowAnnual(syncedTransactions,txFilter,365);return w?{value:w.annual*pDays/365,days:w.days}:{value:0,days:null};}
const from=new Date();from.setFullYear(from.getFullYear()-1);
return{value:scheduledForRange(allExpEntries,from,new Date(),entryFilter)*(pDays/365),days:null};
},[isAllYears,isYearly,displayPeriod,actualsMode,syncedTransactions,txFilter,allExpEntries,entryFilter]);
const rollingAvg=avgInfo.value;

// Budget (this period): everything scheduled to fall due between the period's start and end.
const periodBounds=useMemo(()=>{if(isAllYears)return null;if(isYearly){const y=parseDt(todayStr).getFullYear();return{start:new Date(y,0,1),end:new Date(y,11,31)};}const r=getPeriodRange(displayPeriod,0);return{start:r.start,end:r.fullEnd};},[isAllYears,isYearly,displayPeriod]);
const budgetTotal=useMemo(()=>periodBounds?scheduledForRange(allExpEntries,periodBounds.start,periodBounds.end,entryFilter):0,[periodBounds,allExpEntries,entryFilter]);

const cumulativeData=useMemo(()=>{let sum=0;return bars.map(b=>{sum+=b.val;return sum;});},[bars]);
// Projection: Actuals use the same calculation as the pace line (spent so far + the usual rest of the
// period); Budget mode projects the scheduled total.
const projInfo=useMemo(()=>{
if(isAllYears)return null;
if(actualsMode)return projectPeriodSpend(syncedTransactions,isYearly?'yearly':displayPeriod,txFilter);
return{projected:budgetTotal,periods:null};
},[isAllYears,isYearly,displayPeriod,actualsMode,syncedTransactions,txFilter,budgetTotal]);
const projection=showProj&&projInfo&&projInfo.projected!=null?projInfo.projected:null;

const maxCumul=(showCumul||showProj)&&!isAllYears?Math.max(...cumulativeData,0):0;
const maxVal=Math.max(...bars.map(b=>b.val),showAvg&&!isAllYears?rollingAvg:0,projection||0,showBudget&&!isAllYears?budgetTotal:0,maxCumul,1);
const mostVal=Math.max(...bars.map(b=>b.val));
const mostBar=bars.find(b=>b.val===mostVal&&b.val>0);
const leastBar=bars.filter(b=>b.val>0).sort((a,b)=>a.val-b.val)[0];
const W=320,H=120,PAD=20,barW=Math.max(1,(W-PAD*2)/bars.length-1);
const xOf=i=>PAD+i*(W-PAD*2)/bars.length;
const yOf=v=>H-PAD-(v/maxVal)*(H-PAD*2);
const avgY=yOf(rollingAvg);
const lastActualIdx=actualsMode?(()=>{const f=bars.findIndex(b=>b.isFuture);return f<0?bars.length-1:f-1;})():bars.length-1;
const cumulativePts=bars.map((b,i)=>({x:xOf(i)+barW/2,y:yOf(cumulativeData[i])})).slice(0,Math.max(0,lastActualIdx+1));
const showCumulLine=(showCumul||showProj)&&!isAllYears;
const projTail=projection!=null&&actualsMode&&lastActualIdx<bars.length-1&&cumulativePts.length?{x1:cumulativePts[cumulativePts.length-1].x,y1:cumulativePts[cumulativePts.length-1].y,x2:xOf(bars.length-1)+barW/2,y2:yOf(projection)}:null;

const allYearsAvg=useMemo(()=>{
if(!isAllYears)return 0;
const nonFuture=bars.filter(b=>!b.isFuture);
if(!nonFuture.length)return 0;
return nonFuture.reduce((s,b)=>s+b.val,0)/nonFuture.length;
},[isAllYears,bars]);

const allYearsTrend=useMemo(()=>{
if(!isAllYears)return null;
const nf=bars.filter(b=>!b.isFuture);
const n=nf.length;
if(n<2)return null;
const ys=nf.map(b=>b.val);
const sumX=n*(n-1)/2;
const sumY=ys.reduce((s,y)=>s+y,0);
const sumXY=ys.reduce((s,y,i)=>s+i*y,0);
const sumX2=n*(n-1)*(2*n-1)/6;
const slope=(n*sumXY-sumX*sumY)/(n*sumX2-sumX*sumX);
const intercept=(sumY-slope*sumX)/n;
return{slope,intercept,n};
},[isAllYears,bars]);

const toggles=isAllYears?[
{label:"Stack",active:showStacked,set:setShowStacked},
{label:"Avg",active:showAllTimeAvg,set:setShowAllTimeAvg},
{label:"Trend",active:showAllTimeTrend,set:setShowAllTimeTrend},
]:[
{label:"Stack",active:showStacked,set:setShowStacked},
{label:"Cumul.",active:showCumul,set:setShowCumul},
{label:"Avg",active:showAvg,set:setShowAvg},
{label:"Budget (this period)",active:showBudget,set:setShowBudget},
{label:"Proj.",active:showProj,set:setShowProj},
];

return(
<div className="card">
<Row mb={12}>
<div style={{fontSize:12,fontWeight:700,color:C.t2}}>{isAllYears?"Yearly":isYearly?"Monthly":"Daily"} Expenses</div>
<div style={{fontFamily:F.sans,fontSize:18,fontWeight:700,color:C.red}}>{fmt(bars.reduce((s,b)=>s+b.val,0))}</div>
</Row>
<div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10,alignItems:"center"}}>
{toggles.map(t=><button key={t.label} onClick={()=>t.set(v=>!v)} className={`rb ${t.active?"on":""}`}>{t.label}</button>)}
<div style={{position:"relative",marginLeft:"auto"}}>
<button onClick={e=>{e.stopPropagation();setOpenCat(o=>!o);}} className={`rb ${catFilter!=="All Expenses"?"on":""}`} style={{color:catFilter!=="All Expenses"?CAT_COLORS[catFilter]:undefined}}>
{catFilter==="All Expenses"?"All":catFilter} <span style={{fontSize:9}}>{openCat?"▲":"▼"}</span>
</button>
{openCat&&(
<div onClick={e=>e.stopPropagation()} style={{position:"absolute",right:0,top:"110%",background:C.card,border:`1px solid ${C.border}`,borderRadius:10,padding:6,zIndex:50,minWidth:160,maxHeight:220,overflowY:"auto"}}>
{["All Expenses",...expCats].map(c=>(
<button key={c} onClick={()=>{setCatFilter(c);setOpenCat(false);}} style={{display:"block",width:"100%",background:catFilter===c?`${CAT_COLORS[c]||C.green}18`:C.bg,border:"none",borderRadius:6,padding:"6px 10px",fontSize:12,cursor:"pointer",color:catFilter===c?CAT_COLORS[c]||C.green:C.t2,fontWeight:catFilter===c?700:400,textAlign:"left",marginBottom:2,whiteSpace:"nowrap"}}>
{c}
</button>
))}
</div>
)}
</div>
</div>
{openCat&&<div style={{position:"fixed",inset:0,zIndex:40}} onClick={()=>setOpenCat(false)}/>}
{(mostBar||leastBar||showAvg||showProj||showBudget)&&(
<div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:8}}>
{mostBar&&<div style={{background:C.border,borderRadius:8,padding:"4px 9px",fontSize:11}}><span style={{color:C.t3}}>↑ </span><Mono color={C.red} size={11}>{fmtS(mostBar.val)}</Mono><span style={{color:C.t4,marginLeft:4}}>{mostBar.label}</span></div>}
{leastBar&&<div style={{background:C.border,borderRadius:8,padding:"4px 9px",fontSize:11}}><span style={{color:C.t3}}>↓ </span><Mono color={C.green} size={11}>{fmtS(leastBar.val)}</Mono><span style={{color:C.t4,marginLeft:4}}>{leastBar.label}</span></div>}
{showAvg&&rollingAvg>0&&<div style={{background:C.border,borderRadius:8,padding:"4px 9px",fontSize:11}}><span style={{color:C.t3}}>Avg </span><Mono color={C.green} size={11}>{fmtS(rollingAvg)}</Mono>{avgInfo.days!=null&&<span style={{color:C.t4,marginLeft:4}}>{avgInfo.days<365?`based on ${avgInfo.days} days`:'last 12 months'}</span>}</div>}
{showProj&&projection!=null&&!isAllYears&&<div style={{background:C.border,borderRadius:8,padding:'4px 9px',fontSize:11}}><span style={{color:C.t3}}>Proj. </span><Mono color={C.amber} size={11}>{fmtS(projection)}</Mono>{actualsMode&&projInfo&&<span style={{color:C.t4,marginLeft:4}}>last {projInfo.periods} {isYearly?'year':PWORD[displayPeriod]}{projInfo.periods===1?'':'s'}</span>}</div>}
{showProj&&actualsMode&&projInfo&&projInfo.projected==null&&!isAllYears&&<div style={{background:C.border,borderRadius:8,padding:'4px 9px',fontSize:11,color:C.t4}}>Proj. needs one full past {isYearly?'year':PWORD[displayPeriod]}</div>}
{showBudget&&!isAllYears&&<div style={{background:C.border,borderRadius:8,padding:'4px 9px',fontSize:11}}><span style={{color:C.t3}}>Budget (this period) </span><Mono color={C.purple} size={11}>{fmtS(budgetTotal)}</Mono></div>}
</div>
)}
<div style={{overflowX:"auto",paddingBottom:6}}>
<svg width={isAllYears?Math.max(W,bars.length*26):W} height={H+20} style={{display:"block"}}>
{showAvg&&rollingAvg>0&&<>
<rect x={PAD} y={avgY-(H-PAD*2)*.1} width={W-PAD*2} height={(H-PAD*2)*.2} fill={`${C.green}12`}/>
<line x1={PAD} y1={avgY} x2={W-PAD} y2={avgY} stroke={C.green} strokeWidth={1} strokeDasharray="4 2"/>
<rect x={PAD+3} y={avgY-8} width={28} height={16} rx={3} fill={C.card}/>
<text x={PAD+6} y={avgY} fill={C.green} fontSize={8} fontWeight="700" dominantBaseline="middle" textAnchor="start">avg</text>
</>}
{showProj&&projection!=null&&<>
<line x1={PAD} y1={yOf(projection)} x2={W-PAD} y2={yOf(projection)} stroke={C.amber} strokeWidth={1} strokeDasharray="4 2"/>
<rect x={W-PAD-32} y={yOf(projection)-8} width={30} height={16} rx={3} fill={C.card}/>
<text x={W-PAD-4} y={yOf(projection)} fill={C.amber} fontSize={8} fontWeight="700" textAnchor="end" dominantBaseline="middle">proj</text>
</>}
{showBudget&&budgetTotal>0&&!isAllYears&&<>
<line x1={PAD} y1={yOf(budgetTotal)} x2={W-PAD} y2={yOf(budgetTotal)} stroke={C.purple} strokeWidth={1} strokeDasharray="6 3"/>
<rect x={PAD+34} y={yOf(budgetTotal)-8} width={44} height={16} rx={3} fill={C.card}/>
<text x={PAD+38} y={yOf(budgetTotal)} fill={C.purple} fontSize={8} fontWeight="700" dominantBaseline="middle" textAnchor="start">budget</text>
</>}
{showCumulLine&&cumulativePts.length>1&&<polyline className="cumul-line" points={cumulativePts.map(p=>`${p.x},${p.y}`).join(" ")} fill="none" stroke={C.cyan} strokeWidth={1.5} opacity={.7}/>}
{projTail&&<line className="proj-tail" x1={projTail.x1} y1={projTail.y1} x2={projTail.x2} y2={projTail.y2} stroke={C.amber} strokeWidth={1.5} strokeDasharray="4 3"/>}
{bars.map((b,i)=>{
const x=xOf(i);
if(showStacked&&catFilter==="All Expenses"){
let yStack=H-PAD;
return(
<g key={i}>
{stackCats.filter(c=>b.bycat[c]>0).map(c=>{
const ch=(b.bycat[c]/maxVal)*(H-PAD*2);yStack-=ch;
return <rect key={c} x={x} y={yStack} width={barW} height={ch} rx={1} fill={CAT_COLORS[c]||C.t2} opacity={b.isFuture?.15:.8}/>;
})}
{(isAllYears?i%2===0:(bars.length<=32&&(i%2===0||displayPeriod!=="monthly")))&&<text x={x+barW/2} y={H+16} textAnchor="middle" fill={C.t5} fontSize={9}>{b.label}</text>}
</g>
);
}else{
const bh=Math.max(2,(b.val/maxVal)*(H-PAD*2));
const by=H-PAD-bh;
return(
<g key={i}>
<rect x={x} y={by} width={barW} height={bh} rx={2} fill={showAvg&&rollingAvg>0&&b.val>rollingAvg*1.1?C.red:CAT_COLORS[catFilter]||C.red} opacity={b.val===0?.12:b.isFuture?.15:b.val===mostVal?1:.65}/>
{(isAllYears?i%2===0:(bars.length<=32&&(i%2===0||displayPeriod!=="monthly")))&&<text x={x+barW/2} y={H+16} textAnchor="middle" fill={C.t5} fontSize={9}>{b.label}</text>}
</g>
);
}
})}
{isAllYears&&showAllTimeAvg&&allYearsAvg>0&&(
<>
<line x1={xOf(0)+barW/2} y1={yOf(allYearsAvg)} x2={xOf(bars.length-1)+barW/2} y2={yOf(allYearsAvg)} stroke={C.green} strokeWidth={1} strokeDasharray="4 3" opacity={.55}/>
<text x={xOf(bars.length-1)+barW/2+3} y={yOf(allYearsAvg)-3} textAnchor="start" fill={C.green} fontSize={8} opacity={.7}>avg</text>
</>
)}
{isAllYears&&showAllTimeTrend&&allYearsTrend&&(()=>{
const clamp=v=>Math.max(0,Math.min(maxVal*1.05,v));
const y0=clamp(allYearsTrend.intercept);
const y1=clamp(allYearsTrend.slope*(allYearsTrend.n-1)+allYearsTrend.intercept);
const x0=xOf(0)+barW/2;
const x1=xOf(allYearsTrend.n-1)+barW/2;
return(
<>
<line x1={x0} y1={yOf(y0)} x2={x1} y2={yOf(y1)} stroke={C.cyan} strokeWidth={1.5} opacity={.55}/>
<text x={x1+3} y={yOf(y1)-3} textAnchor="start" fill={C.cyan} fontSize={8} opacity={.7}>trend</text>
</>
);
})()}
</svg>
</div>
<div style={{fontSize:10,color:C.t5,marginBottom:4}}>Money leaving your accounts. Bills paid from sinking funds appear when paid.</div>
<div style={{display:'flex',gap:8,flexWrap:'wrap',fontSize:10,color:C.t3}}>
{showStacked&&stackCats.filter(c=>bars.some(b=>(b.bycat[c]||0)>0)).map(c=><div key={c} style={{display:'flex',alignItems:'center',gap:4}}><span style={{width:8,height:8,background:CAT_COLORS[c]||C.t2,borderRadius:2,display:'inline-block'}}/>{c}</div>)}
</div>
</div>
);
}

// ── CALENDAR ──────────────────────────────────────────────────
// Entries that fall in a month, each at its monthly amount. The month tile and its detail both use this.
function monthEntryTotals(entries,y,m){
const days=datesInRange(new Date(y,m,1),new Date(y,m+1,0));
const list=entries.filter(e=>days.some(d=>occursOn(e,d)));
const inc=list.filter(e=>e.type==='income'),exp=list.filter(e=>e.type==='expense');const sum=l=>l.reduce((s,e)=>s+periodAmt(e,30.44),0);
return{inc,exp,totalIn:sum(inc),totalOut:sum(exp)};
}
function CalendarWidget({entries,displayPeriod,actualsMode=false,syncedTransactions=[]}){
const isYearly=displayPeriod==="yearly";
const isAllYears=displayPeriod==="allyears";
const[calYear,setCalYear]=useState(today.getFullYear());
const[calMonth,setCalMonth]=useState(today.getMonth());
const[sel,setSel]=useState(null);
const[selMonth,setSelMonth]=useState(null);
const[selYear,setSelYear]=useState(null);
const prev=()=>{setSel(null);if(isYearly)setCalYear(y=>y-1);else if(calMonth===0){setCalMonth(11);setCalYear(y=>y-1);}else setCalMonth(m=>m-1);};
const next=()=>{setSel(null);if(isYearly)setCalYear(y=>y+1);else if(calMonth===11){setCalMonth(0);setCalYear(y=>y+1);}else setCalMonth(m=>m+1);};
if(isAllYears){
const earliest=entries.reduce((min,e)=>{const y=parseDt(e.startDate).getFullYear();return y<min?y:min;},today.getFullYear());
const currentYear=today.getFullYear();
const totalYears=Math.max(12,currentYear-earliest+1);
const yearList=Array.from({length:totalYears},(_,i)=>{
const y=earliest+i;
const isFuture=y>currentYear;
let inc=0,exp=0,sav=0;
if(!isFuture){
if(actualsMode){
syncedTransactions.filter(t=>t.date.startsWith(String(y))).forEach(t=>{
if(isIncomeTx(t))inc+=Math.abs(t.amount);
else if(isSavingsDepositRow(t))sav+=Math.abs(t.amount);
else if(isOutflowTx(t))exp+=Math.abs(t.amount);
});
}else{
datesInRange(new Date(y,0,1),new Date(y,11,31)).forEach(d=>{
entries.filter(e=>e.type==="income"&&occursOn(e,d)).forEach(e=>{inc+=e.amount;});
entries.filter(e=>e.type==="expense"&&occursOn(e,d)).forEach(e=>{
if(SAVINGS_CATS.has(e.category))sav+=e.amount;
else exp+=e.amount;
});
});
}
}
return{year:y,inc,exp,sav,isCurrent:y===currentYear,isFuture};
});
const selYearData=selYear!==null?yearList.find(y=>y.year===selYear):null;
const yearEntryTotals=selYearData&&!selYearData.isFuture?(()=>{
const totals={};
datesInRange(new Date(selYear,0,1),new Date(selYear,11,31)).forEach(d=>{
const mk=`${d.getFullYear()}-${pad(d.getMonth()+1)}`;
entries.filter(e=>occursOn(e,d)).forEach(e=>{
const amt=e.recur==="Variable"?varActual(e,mk):e.amount;
if(!totals[e.id])totals[e.id]={entry:e,total:0};
totals[e.id].total+=amt;
});
});
return Object.values(totals);
})():null;
const yearInc=yearEntryTotals?yearEntryTotals.filter(({entry:e})=>e.type==="income"):[];
const yearExp=yearEntryTotals?yearEntryTotals.filter(({entry:e})=>e.type==="expense"):[];
const yearTotalIn=yearInc.reduce((s,{total})=>s+total,0);
const yearTotalOut=yearExp.reduce((s,{total})=>s+total,0);
return(
<div className="card" style={{padding:16}}>
<div style={{fontSize:14,fontWeight:700,color:C.t2,marginBottom:14}}>Yearly View</div>
<div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
{yearList.map(y=>(
<div key={y.year} onClick={()=>setSelYear(selYear===y.year?null:y.year)} style={{background:selYear===y.year?"rgba(110,231,183,.18)":C.bg,border:`1px solid ${selYear===y.year?C.green:y.isCurrent?C.green:C.border}`,borderRadius:10,padding:"8px 10px",opacity:y.isFuture?0.35:1,cursor:"pointer"}}>
<div style={{fontSize:11,fontWeight:700,color:y.isCurrent?C.green:C.t3,marginBottom:4}}>{y.year}</div>
{y.isFuture?<div style={{fontSize:10,color:C.t5}}>—</div>:<>
{y.inc>0&&<div style={{fontSize:10,fontFamily:"'DM Sans',sans-serif",fontWeight:700,letterSpacing:"-0.02em",color:C.green}}>+{fmtS(y.inc)}</div>}
{y.exp>0&&<div style={{fontSize:10,fontFamily:"'DM Sans',sans-serif",fontWeight:700,letterSpacing:"-0.02em",color:C.red}}>−{fmtS(y.exp)}</div>}
{y.sav>0&&<div style={{fontSize:10,fontFamily:"'DM Sans',sans-serif",fontWeight:700,letterSpacing:"-0.02em",color:C.cyan}}>↑{fmtS(y.sav)}</div>}
{!y.inc&&!y.exp&&!y.sav&&<div style={{fontSize:10,color:C.t5}}>—</div>}
</>}
</div>
))}
</div>
<div style={{display:"flex",gap:14,fontSize:10,color:C.t3,marginTop:12,flexWrap:"wrap"}}>
<div style={{display:"flex",alignItems:"center",gap:4}}><span style={{width:8,height:8,background:C.green,borderRadius:2,display:"inline-block"}}/>Income</div>
<div style={{display:"flex",alignItems:"center",gap:4}}><span style={{width:8,height:8,background:C.red,borderRadius:2,display:"inline-block"}}/>Expenses</div>
<div style={{display:"flex",alignItems:"center",gap:4}}><span style={{width:8,height:8,background:C.cyan,borderRadius:2,display:"inline-block"}}/>Savings</div>
</div>
{selYearData&&!selYearData.isFuture&&(
<div style={{borderTop:`1px solid ${C.border}`,paddingTop:14,marginTop:14}}>
<Row mb={12}><div style={{fontSize:13,fontWeight:700,color:C.t1}}>{selYearData.year}</div><button onClick={()=>setSelYear(null)} style={{background:"none",border:"none",color:C.t4,fontSize:18,cursor:"pointer"}}>×</button></Row>
{actualsMode?(()=>{
const yStr=String(selYearData.year);
const yTxns=syncedTransactions.filter(t=>t.date.startsWith(yStr));
const yInc=yTxns.filter(t=>isIncomeTx(t)).reduce((s,t)=>s+Math.abs(t.amount),0);
const yExp=yTxns.filter(t=>isOutflowTx(t)).reduce((s,t)=>s+Math.abs(t.amount),0);
const ySav=yTxns.filter(isSavingsDepositRow).reduce((s,t)=>s+Math.abs(t.amount),0);
const monthRows=Array.from({length:12},(_,m)=>{
const mStr=`${yStr}-${pad(m+1)}`;
const mTxns=yTxns.filter(t=>t.date.startsWith(mStr));
const mInc=mTxns.filter(t=>isIncomeTx(t)).reduce((s,t)=>s+Math.abs(t.amount),0);
const mExp=mTxns.filter(t=>isOutflowTx(t)).reduce((s,t)=>s+Math.abs(t.amount),0);
return{m,mInc,mExp,hasTxns:mTxns.length>0};
});
return(<>
{yTxns.length===0&&<div style={{textAlign:'center',padding:'16px 0',color:C.t5,fontSize:13}}>No transactions this year</div>}
{yTxns.length>0&&<>
<div style={{display:'flex',gap:12,marginBottom:12}}>
{yInc>0&&<div style={{flex:1,background:'rgba(110,231,183,.07)',borderRadius:8,padding:'8px 12px'}}><div style={{fontSize:10,color:C.t4,marginBottom:2}}>Income</div><Mono color={C.green} size={14}>+{fmt(yInc)}</Mono></div>}
{yExp>0&&<div style={{flex:1,background:'rgba(251,113,133,.07)',borderRadius:8,padding:'8px 12px'}}><div style={{fontSize:10,color:C.t4,marginBottom:2}}>Expenses</div><Mono color={C.red} size={14}>−{fmt(yExp)}</Mono></div>}
{ySav>0&&<div style={{flex:1,background:'rgba(6,182,212,.07)',borderRadius:8,padding:'8px 12px'}}><div style={{fontSize:10,color:C.t4,marginBottom:2}}>Savings</div><Mono color={C.cyan} size={14}>↑{fmt(ySav)}</Mono></div>}
</div>
<div style={{fontSize:11,fontWeight:700,color:C.t3,marginBottom:6,textTransform:'uppercase',letterSpacing:'.06em'}}>Monthly breakdown</div>
{monthRows.filter(r=>r.hasTxns).map(({m,mInc,mExp})=>(
<div key={m} style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'5px 0',borderBottom:`1px solid ${C.border}`}}>
<span style={{fontSize:12,color:C.t3,width:34}}>{MON_SHORT[m]}</span>
{mInc>0?<Mono color={C.green} size={11}>+{fmtS(mInc)}</Mono>:<span/>}
{mExp>0?<Mono color={C.red} size={11}>−{fmtS(mExp)}</Mono>:<span/>}
<Mono color={mInc-mExp>=0?C.green:C.red} size={11}>{mInc-mExp>=0?'+':'−'}{fmtS(Math.abs(mInc-mExp))}</Mono>
</div>
))}
</>}
</>);
})():(
<>
{yearInc.length===0&&yearExp.length===0&&<div style={{textAlign:"center",padding:"16px 0",color:C.t5,fontSize:13}}>No payments this year</div>}
{yearInc.length>0&&<>
<Label color={C.green} mb={6}>Incoming</Label>
{yearInc.map(({entry:e,total})=>(
<div key={e.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 10px",background:"rgba(110,231,183,.06)",borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.green}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{e.label}</div><div style={{fontSize:10,color:C.t4}}>{e.category}{e.recur!=="One-off"?` · ${e.recur}`:""}</div></div>
<Mono color={C.green} size={13}>+{fmt(total)}</Mono>
</div>
))}
</>}
{yearExp.length>0&&<>
<Label color={C.red} mb={6}>Outgoings</Label>
{yearExp.map(({entry:e,total})=>(
<div key={e.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 10px",background:"rgba(251,113,133,.06)",borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.red}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{e.label}</div><div style={{fontSize:10,color:C.t4}}>{e.category}{e.recur!=="One-off"?` · ${e.recur}`:""}</div></div>
<Mono color={C.red} size={13}>−{fmt(total)}</Mono>
</div>
))}
</>}
{(yearInc.length>0||yearExp.length>0)&&(
<div style={{display:"flex",justifyContent:"space-between",borderTop:`1px solid ${C.border}`,paddingTop:10,marginTop:4}}>
{yearTotalIn>0&&<Mono color={C.green} size={12}>+{fmt(yearTotalIn)} in</Mono>}
{yearTotalOut>0&&<Mono color={C.red} size={12}>−{fmt(yearTotalOut)} out</Mono>}
{yearTotalIn>0&&yearTotalOut>0&&<Mono color={yearTotalIn-yearTotalOut>=0?C.green:C.red} size={12}>{yearTotalIn-yearTotalOut>=0?"+":"−"}{fmt(Math.abs(yearTotalIn-yearTotalOut))} net</Mono>}
</div>
)}
</>
)}
</div>
)}
</div>
);
}
if(isYearly){
let mInc=[],mExp=[],mTotalIn=0,mTotalOut=0;
if(selMonth!==null){
const r=monthEntryTotals(entries,calYear,selMonth);mInc=r.inc;mExp=r.exp;mTotalIn=r.totalIn;mTotalOut=r.totalOut;
}
return(
<div className="card" style={{padding:16}}>
<Row mb={14}><span style={{fontSize:14,fontWeight:700,color:C.t2}}>Monthly View</span>
<div style={{display:"flex",alignItems:"center",gap:10}}>
<button onClick={prev} style={{background:"none",border:"none",color:C.t3,cursor:"pointer",fontSize:18}}>‹</button>
<span style={{fontSize:13,fontWeight:700,color:C.t1}}>{calYear}</span>
<button onClick={next} style={{background:"none",border:"none",color:C.t3,cursor:"pointer",fontSize:18}}>›</button>
</div>
</Row>
<div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
{Array.from({length:12},(_,m)=>{
let inc=0,exp=0;
if(actualsMode){
const mStr=`${calYear}-${pad(m+1)}`;
syncedTransactions.filter(t=>t.date.startsWith(mStr)).forEach(t=>{
if(isIncomeTx(t))inc+=Math.abs(t.amount);
else if(isOutflowTx(t))exp+=Math.abs(t.amount);
});
}else{
const r=monthEntryTotals(entries,calYear,m);inc=r.totalIn;exp=r.totalOut;
}
const isCurrentMonth=calYear===today.getFullYear()&&m===today.getMonth();
return(
<div key={m} onClick={()=>setSelMonth(selMonth===m?null:m)} style={{background:selMonth===m?"rgba(110,231,183,.18)":isCurrentMonth?"rgba(110,231,183,.08)":C.bg,border:`1px solid ${selMonth===m?C.green:isCurrentMonth?C.green:C.border}`,borderRadius:10,padding:"8px 10px",cursor:"pointer"}}>
<div style={{fontSize:11,fontWeight:700,color:isCurrentMonth?C.green:C.t3,marginBottom:4}}>{MON_SHORT[m]}</div>
{inc>0&&<div style={{fontSize:11,fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",color:C.green}}>+{fmtS(inc)}</div>}
{exp>0&&<div style={{fontSize:11,fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",color:C.red}}>−{fmtS(exp)}</div>}
{!inc&&!exp&&<div style={{fontSize:10,color:C.t5}}>—</div>}
</div>
);
})}
</div>
{selMonth!==null&&(
<div style={{borderTop:`1px solid ${C.border}`,paddingTop:14,marginTop:14}}>
<Row mb={12}>
<span style={{fontSize:13,fontWeight:700,color:C.t1}}>{MON_SHORT[selMonth]} {calYear}</span>
<button onClick={()=>setSelMonth(null)} style={{background:"none",border:"none",color:C.t4,fontSize:18,cursor:"pointer"}}>×</button>
</Row>
{actualsMode?(()=>{
const mStr=`${calYear}-${pad(selMonth+1)}`;
const mTxns=syncedTransactions.filter(t=>t.date.startsWith(mStr));
const incTxns=mTxns.filter(t=>isIncomeTx(t));
const expTxns=mTxns.filter(t=>isOutflowTx(t));
const savTxns=mTxns.filter(isSavingsDepositRow);
const totalIn=incTxns.reduce((s,t)=>s+Math.abs(t.amount),0);
const totalOut=expTxns.reduce((s,t)=>s+Math.abs(t.amount),0);
return(<>
{mTxns.length===0&&<div style={{textAlign:'center',padding:'12px 0',color:C.t5,fontSize:13}}>No transactions this month</div>}
{incTxns.length>0&&<><Label color={C.green} mb={6}>Incoming</Label>
{incTxns.map(t=>(
<div key={t.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'7px 10px',background:'rgba(110,231,183,.06)',borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.green}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{t.merchant||t.description}</div><div style={{fontSize:10,color:C.t4}}>{t.ledgerlyCategory}</div></div>
<Mono color={C.green} size={13}>+{fmt(Math.abs(t.amount))}</Mono>
</div>
))}</>}
{expTxns.length>0&&<><Label color={C.red} mb={6}>Outgoings</Label>
{expTxns.map(t=>(
<div key={t.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'7px 10px',background:'rgba(251,113,133,.06)',borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.red}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{t.merchant||t.description}</div><div style={{fontSize:10,color:C.t4}}>{t.ledgerlyCategory}</div></div>
<Mono color={C.red} size={13}>−{fmt(Math.abs(t.amount))}</Mono>
</div>
))}</>}
{savTxns.length>0&&<><Label color={C.cyan} mb={6}>Savings</Label>
{savTxns.map(t=>(
<div key={t.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'7px 10px',background:'rgba(6,182,212,.06)',borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.cyan}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{t.merchant||t.description}</div><div style={{fontSize:10,color:C.t4}}>{t.ledgerlyCategory}</div></div>
<Mono color={C.cyan} size={13}>+{fmt(Math.abs(t.amount))}</Mono>
</div>
))}</>}
{(totalIn>0||totalOut>0)&&(
<div style={{display:'flex',justifyContent:'space-between',borderTop:`1px solid ${C.border}`,paddingTop:10,marginTop:4}}>
{totalIn>0&&<Mono color={C.green} size={12}>+{fmt(totalIn)} in</Mono>}
{totalOut>0&&<Mono color={C.red} size={12}>−{fmt(totalOut)} out</Mono>}
{totalIn>0&&totalOut>0&&<Mono color={totalIn-totalOut>=0?C.green:C.red} size={12}>{totalIn-totalOut>=0?'+':'−'}{fmtS(Math.abs(totalIn-totalOut))} net</Mono>}
</div>
)}
</>);
})():(
<>
{mInc.length===0&&mExp.length===0&&<div style={{textAlign:"center",padding:"12px 0",color:C.t5,fontSize:13}}>No entries this month</div>}
{mInc.length>0&&<>
<Label color={C.green} mb={6}>Income</Label>
{mInc.map(e=>(
<div key={e.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 10px",background:"rgba(110,231,183,.06)",borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.green}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{e.label}</div><div style={{fontSize:10,color:C.t4}}>{e.category}{e.recur!=="One-off"?` · ${e.recur}`:""}</div></div>
<Mono color={C.green} size={13}>+{fmt(periodAmt(e,30.44))}</Mono>
</div>
))}
</>}
{mExp.length>0&&<>
<Label color={C.red} mb={6}>Expenses</Label>
{mExp.map(e=>(
<div key={e.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 10px",background:"rgba(251,113,133,.06)",borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.red}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{e.label}</div><div style={{fontSize:10,color:C.t4}}>{e.category}{e.recur!=="One-off"?` · ${e.recur}`:""}</div></div>
<Mono color={C.red} size={13}>−{fmt(periodAmt(e,30.44))}</Mono>
</div>
))}
</>}
{(mInc.length>0||mExp.length>0)&&(
<div style={{display:"flex",justifyContent:"space-between",borderTop:`1px solid ${C.border}`,paddingTop:10,marginTop:4}}>
{mTotalIn>0&&<Mono color={C.green} size={12}>+{fmt(mTotalIn)} in</Mono>}
{mTotalOut>0&&<Mono color={C.red} size={12}>−{fmt(mTotalOut)} out</Mono>}
{mTotalIn>0&&mTotalOut>0&&<Mono color={mTotalIn-mTotalOut>=0?C.green:C.red} size={12}>{mTotalIn-mTotalOut>=0?"+":"−"}{fmt(Math.abs(mTotalIn-mTotalOut))} net</Mono>}
</div>
)}
</>
)}
</div>
)}
</div>
);
}
const firstDay=new Date(calYear,calMonth,1).getDay();
const daysInMonth=new Date(calYear,calMonth+1,0).getDate();
const cells=[];
for(let i=0;i<firstDay;i++)cells.push(null);
for(let d=1;d<=daysInMonth;d++)cells.push(d);
const selEntries=sel?entries.filter(e=>occursOn(e,sel)):[];
const selInc=selEntries.filter(e=>e.type==="income");
// Actuals: real days leave out transfers to savings, so days to come do too (listed, not totalled).
const isSavingEntry=e=>actualsMode&&SAVINGS_CATS.has(e.category)&&!INVEST_CATS.has(e.category);
const selSav=selEntries.filter(e=>e.type==="expense"&&isSavingEntry(e));
const selExp=selEntries.filter(e=>e.type==="expense"&&!isSavingEntry(e));
const selTotalIn=selInc.reduce((s,e)=>s+e.amount,0);
const selTotalOut=selExp.reduce((s,e)=>s+e.amount,0);
return(
<div className="card" style={{padding:16}}>
<Row mb={12}><span style={{fontSize:14,fontWeight:700,color:C.t2}}>Daily View</span>
<div style={{display:"flex",alignItems:"center",gap:10}}>
<button onClick={prev} style={{background:"none",border:"none",color:C.t3,cursor:"pointer",fontSize:18}}>‹</button>
<span style={{fontSize:13,fontWeight:700,color:C.t1}}>{MON_SHORT[calMonth]} {calYear}</span>
<button onClick={next} style={{background:"none",border:"none",color:C.t3,cursor:"pointer",fontSize:18}}>›</button>
</div>
</Row>
<div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:2,marginBottom:4}}>
{DAYS_SHORT.map(d=><div key={d} style={{textAlign:"center",fontSize:9,color:C.t4,fontWeight:700,padding:"2px 0"}}>{d}</div>)}
</div>
<div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:2,marginBottom:sel?14:0}}>
{cells.map((day,i)=>{
if(!day)return <div key={`e${i}`}/>;
const date=new Date(calYear,calMonth,day);
const dStr=dateKey(date);
const isFutureDate=date>today;
const dayTxns=actualsMode&&!isFutureDate?syncedTransactions.filter(t=>t.date===dStr):null;
const inc=actualsMode&&!isFutureDate?dayTxns.filter(t=>isIncomeTx(t)).reduce((s,t)=>s+Math.abs(t.amount),0):dailyTotal(entries,date,'income');
const exp=actualsMode&&!isFutureDate?dayTxns.filter(t=>isOutflowTx(t)).reduce((s,t)=>s+Math.abs(t.amount),0):dailyTotal(entries.filter(e=>!isSavingEntry(e)),date,'expense');
const isToday=dateKey(date)===todayStr;
const isSel=sel&&dateKey(date)===dateKey(sel);
const hasAct=inc>0||exp>0;
return(
<div key={`${calYear}-${calMonth}-${day}`} onClick={()=>setSel(isSel?null:date)}
style={{background:isSel?"rgba(110,231,183,.18)":isToday?"rgba(110,231,183,.08)":C.bg,border:`1px solid ${isSel?C.green:isToday?"rgba(110,231,183,.4)":hasAct?"#1e3a2e":C.border}`,borderRadius:6,padding:"4px 3px",minHeight:44,cursor:"pointer"}}>
<div style={{fontSize:10,fontWeight:isToday||isSel?700:500,color:isSel||isToday?C.green:C.t3,textAlign:"center",marginBottom:2}}>
{day}{isToday&&<span style={{display:"inline-block",width:4,height:4,borderRadius:"50%",background:C.green,marginLeft:2,verticalAlign:"middle"}}/>}
</div>
{inc>0&&<div style={{fontSize:9,fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",color:C.green,textAlign:"center"}}>+{fmtS(inc)}</div>}
{exp>0&&<div style={{fontSize:9,fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",color:C.red,textAlign:"center"}}>−{fmtS(exp)}</div>}
</div>
);
})}
</div>
{sel&&(
<div style={{borderTop:`1px solid ${C.border}`,paddingTop:14}}>
<Row mb={12}>
<div>
<span style={{fontSize:13,fontWeight:700,color:C.t1}}>{DAYS_SHORT[sel.getDay()]} {sel.getDate()} {MON_SHORT[sel.getMonth()]}</span>
{dateKey(sel)===todayStr&&<span style={{marginLeft:8,fontSize:10,background:"rgba(110,231,183,.15)",color:C.green,borderRadius:6,padding:"2px 7px",fontWeight:700}}>Today</span>}
{sel>today&&<span style={{marginLeft:8,fontSize:10,background:"rgba(167,139,250,.12)",color:C.purple,borderRadius:6,padding:"2px 7px",fontWeight:700}}>Upcoming</span>}
</div>
<button onClick={()=>setSel(null)} style={{background:"none",border:"none",color:C.t4,fontSize:18,cursor:"pointer"}}>×</button>
</Row>
{actualsMode&&sel<=today?(()=>{
const dStr=dateKey(sel);
const dayTxns=syncedTransactions.filter(t=>t.date===dStr);
const incTxns=dayTxns.filter(t=>isIncomeTx(t));
const expTxns=dayTxns.filter(t=>isOutflowTx(t));
const savTxns=dayTxns.filter(isSavingsDepositRow);
const totalIn=incTxns.reduce((s,t)=>s+Math.abs(t.amount),0);
const totalOut=expTxns.reduce((s,t)=>s+Math.abs(t.amount),0);
return(<>
{dayTxns.length===0&&<div style={{textAlign:'center',padding:'16px 0',color:C.t5,fontSize:13}}>No transactions on this day</div>}
{incTxns.length>0&&<><Label color={C.green} mb={6}>Incoming</Label>
{incTxns.map(t=>(
<div key={t.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'7px 10px',background:'rgba(110,231,183,.06)',borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.green}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{t.merchant||t.description}</div><div style={{fontSize:10,color:C.t4}}>{t.ledgerlyCategory}</div></div>
<Mono color={C.green} size={13}>+{fmt(Math.abs(t.amount))}</Mono>
</div>
))}</>}
{expTxns.length>0&&<><Label color={C.red} mb={6}>Outgoings</Label>
{expTxns.map(t=>(
<div key={t.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'7px 10px',background:'rgba(251,113,133,.06)',borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.red}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{t.merchant||t.description}</div><div style={{fontSize:10,color:C.t4}}>{t.ledgerlyCategory}</div></div>
<Mono color={C.red} size={13}>−{fmt(Math.abs(t.amount))}</Mono>
</div>
))}</>}
{savTxns.length>0&&<><Label color={C.cyan} mb={6}>Savings</Label>
{savTxns.map(t=>(
<div key={t.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'7px 10px',background:'rgba(6,182,212,.06)',borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.cyan}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{t.merchant||t.description}</div><div style={{fontSize:10,color:C.t4}}>{t.ledgerlyCategory}</div></div>
<Mono color={C.cyan} size={13}>+{fmt(Math.abs(t.amount))}</Mono>
</div>
))}</>}
{(totalIn>0||totalOut>0)&&(
<div style={{display:'flex',justifyContent:'space-between',borderTop:`1px solid ${C.border}`,paddingTop:10,marginTop:4}}>
{totalIn>0&&<Mono color={C.green} size={12}>+{fmt(totalIn)} in</Mono>}
{totalOut>0&&<Mono color={C.red} size={12}>−{fmt(totalOut)} out</Mono>}
{totalIn>0&&totalOut>0&&<Mono color={totalIn-totalOut>=0?C.green:C.red} size={12}>{totalIn-totalOut>=0?'+':'−'}{fmtS(Math.abs(totalIn-totalOut))} net</Mono>}
</div>
)}
</>);
})():(
<>
{selEntries.length===0&&<div style={{textAlign:"center",padding:"16px 0",color:C.t5,fontSize:13}}>No payments on this day</div>}
{selInc.length>0&&<>
<Label color={C.green} mb={6}>Incoming</Label>
{selInc.map(e=>(
<div key={e.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 10px",background:"rgba(110,231,183,.06)",borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.green}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{e.label}</div><div style={{fontSize:10,color:C.t4}}>{e.category}{e.recur!=="One-off"?` · ${e.recur}`:""}</div></div>
<Mono color={C.green} size={13}>+{fmt(e.amount)}</Mono>
</div>
))}
</>}
{selExp.length>0&&<>
<Label color={C.red} mb={6}>Outgoings</Label>
{selExp.map(e=>(
<div key={e.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 10px",background:"rgba(251,113,133,.06)",borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.red}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{e.label}</div><div style={{fontSize:10,color:C.t4}}>{e.category}{e.recur!=="One-off"?` · ${e.recur}`:""}</div></div>
<Mono color={C.red} size={13}>−{fmt(e.amount)}</Mono>
</div>
))}
</>}
{selSav.length>0&&<>
<Label color={C.cyan} mb={6}>Savings</Label>
{selSav.map(e=>(
<div key={e.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 10px",background:"rgba(6,182,212,.06)",borderRadius:8,marginBottom:4,borderLeft:`2px solid ${C.cyan}`}}>
<div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{e.label}</div><div style={{fontSize:10,color:C.t4}}>{e.category}{e.recur!=="One-off"?` · ${e.recur}`:""}</div></div>
<Mono color={C.cyan} size={13}>+{fmt(e.amount)}</Mono>
</div>
))}
</>}
{selEntries.length>0&&(
<div style={{display:"flex",justifyContent:"space-between",borderTop:`1px solid ${C.border}`,paddingTop:10,marginTop:4}}>
{selTotalIn>0&&<Mono color={C.green} size={12}>+{fmt(selTotalIn)} in</Mono>}
{selTotalOut>0&&<Mono color={C.red} size={12}>−{fmt(selTotalOut)} out</Mono>}
{selTotalIn>0&&selTotalOut>0&&<Mono color={selTotalIn-selTotalOut>=0?C.green:C.red} size={12}>{selTotalIn-selTotalOut>=0?"+":"−"}{fmt(Math.abs(selTotalIn-selTotalOut))} net</Mono>}
</div>
)}
</>
)}
</div>
)}
</div>
);
}

// ── UPCOMING PAYMENTS ─────────────────────────────────────────
// nth occurrence of a recurring date, always computed from the original (base) date so month-end
// dates don't drift: months are added to the base year/month and the day clamped to that month.
function nthOccurrence(baseStr,recur,n){
const b=parseDt(baseStr);
if(recur==='Weekly'||recur==='Fortnightly'){const d=new Date(b);d.setDate(d.getDate()+n*(recur==='Weekly'?7:14));return dateKey(d);}
const step={Monthly:1,Quarterly:3,Yearly:12}[recur];
if(!step)return baseStr;
const total=b.getMonth()+n*step;
const y=b.getFullYear()+Math.floor(total/12),m=((total%12)+12)%12;
return dateKey(new Date(y,m,Math.min(b.getDate(),new Date(y,m+1,0).getDate())));
}
// First occurrence of base's series on or after minStr.
function occurrenceOnOrAfter(baseStr,recur,minStr){
let n=0,d=baseStr;
while(d<minStr&&n<20000){n++;d=nthOccurrence(baseStr,recur,n);}
return d;
}
// Next occurrence strictly after dateStr, in the series anchored at anchorStr.
function advanceDueDate(dateStr,recur,anchorStr=dateStr){
const next=parseDt(dateStr);next.setDate(next.getDate()+1);
return occurrenceOnOrAfter(anchorStr,recur,dateKey(next));
}
function effectiveNextDue(payment){
if(payment.recur==='One-off')return payment.dueDate;
const anchor=payment.anchorDate||payment.dueDate;
return occurrenceOnOrAfter(anchor,payment.recur,payment.dueDate>todayStr?payment.dueDate:todayStr);
}
function nextDueFromEntry(entry){
if(!entry.startDate||entry.recur==='One-off'||entry.recur==='Variable')return null;
return occurrenceOnOrAfter(entry.startDate,entry.recur,todayStr);
}
// Mark bills paid from transactions that are new to the app. A transaction matches a bill's due date
// within 5 days and 10% of its amount. One transaction pays at most one bill, one time: the due date
// moves past the instalment it paid, so the same payment can't move it again.
function markBillsPaid(payments,added){
const txs=added.filter(t=>t.ledgerlyType==='expense'&&!t.hiddenTransfer&&!t.isSinkingFundDeposit&&!t.isSavingsDeposit&&!t.linkedPayoutId);
const cands=[];
txs.forEach(t=>payments.forEach(p=>{
const amount=Number(p.amount)||0;if(!(amount>0)||!p.dueDate)return;
const amtDiff=Math.abs(Math.abs(t.amount)-amount)/amount;if(amtDiff>0.1)return;
const anchor=p.anchorDate||p.dueDate;const td=parseDt(t.date);const gap=o=>Math.abs(daysBetween(parseDt(o),td));
let due=null;
if(p.recur==='One-off')due=p.dueDate;
else for(let n=0;n<20000;n++){const o=nthOccurrence(anchor,p.recur,n);if(daysBetween(td,parseDt(o))>5)break;if(o>=p.dueDate&&(due==null||gap(o)<gap(due)))due=o;}
if(due==null||gap(due)>5)return;
cands.push({t,p,due,days:gap(due),amtDiff,linked:!!p.akahuAccountId&&p.akahuAccountId===t.account});
}));
cands.sort((a,b)=>(b.linked-a.linked)||a.amtDiff-b.amtDiff||a.days-b.days);
const usedT=new Set(),paid=new Map();
cands.forEach(c=>{if(usedT.has(c.t.id)||paid.has(c.p.id))return;usedT.add(c.t.id);paid.set(c.p.id,c.due);});
if(!paid.size)return payments;
return payments.map(p=>{
if(!paid.has(p.id))return p;
if(p.recur==='One-off')return null;
const anchor=p.anchorDate||p.dueDate;
return{...p,anchorDate:anchor,dueDate:advanceDueDate(paid.get(p.id),p.recur,anchor),...(p.akahuAccountId?{}:{saved:0})};
}).filter(Boolean);
}
function PaymentForm({value,onChange,onSubmit,onCancel,submitLabel,akahuBalances=[]}){
return(
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:14,marginBottom:12}}>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:10}}>
<div style={{gridColumn:'1/-1'}}><label style={{fontSize:11,color:C.t3,display:'block',marginBottom:4}}>Name</label><input className="fi" placeholder="e.g. Car insurance" value={value.name} onChange={e=>onChange(f=>({...f,name:e.target.value}))} style={{padding:'8px 12px'}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:'block',marginBottom:4}}>Total amount ($)</label><input className="fi" type="text" inputMode="decimal" value={value.amount} onFocus={e=>e.target.select()} onChange={e=>onChange(f=>({...f,amount:typed(e)}))} style={{padding:'8px 12px'}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:'block',marginBottom:4}}>Already saved ($)</label><input className="fi" type="text" inputMode="decimal" value={value.saved} onFocus={e=>e.target.select()} onChange={e=>onChange(f=>({...f,saved:typed(e)}))} style={{padding:'8px 12px'}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:'block',marginBottom:4}}>Due date</label><input className="fi" type="date" value={value.dueDate} onChange={e=>onChange(f=>({...f,dueDate:e.target.value}))} style={{padding:'8px 12px'}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:'block',marginBottom:4}}>Frequency</label><select className="fi" value={value.recur} onChange={e=>onChange(f=>({...f,recur:e.target.value}))} style={{padding:'8px 12px'}}>{['Weekly','Fortnightly','Monthly','Quarterly','Yearly','One-off'].map(r=><option key={r}>{r}</option>)}</select></div>
{AKAHU_ENABLED&&akahuBalances.length>0&&<div style={{gridColumn:'1/-1'}}><label style={{fontSize:11,color:C.t3,display:'block',marginBottom:4}}>Link to Akahu account (auto-updates saved amount)</label><select className="fi" value={value.akahuAccountId||''} onChange={e=>onChange(f=>({...f,akahuAccountId:e.target.value}))} style={{padding:'8px 12px'}}><option value=''>— not linked —</option>{akahuBalances.filter(a=>a.type!=='LOAN').map(a=><option key={a.id} value={a.id}>{a.name} — ${a.balance?.toLocaleString('en-NZ',{minimumFractionDigits:2,maximumFractionDigits:2})}</option>)}</select></div>}
</div>
<div style={{display:'flex',gap:8}}><GradBtn onClick={onSubmit}>{submitLabel}</GradBtn><button onClick={onCancel} className="rb" style={{flex:'none'}}>Cancel</button></div>
</div>
);
}
function UpcomingPayments({payments,setPayments,entries=[],displayPeriod='monthly',akahuBalances=[]}){
const[showAdd,setShowAdd]=useState(false);
const[showImport,setShowImport]=useState(false);
const[editingId,setEditingId]=useState(null);
const BLANK={name:'',amount:'',dueDate:todayStr,recur:'Monthly',saved:0,akahuAccountId:''};
const[form,setForm]=useState(BLANK);
const[editDraft,setEditDraft]=useState(null);
const sorted=useMemo(()=>payments.map(p=>({...p,_next:effectiveNextDue(p)})).sort((a,b)=>a._next.localeCompare(b._next)),[payments]);
const in30=useMemo(()=>{const d=parseDt(todayStr);d.setDate(d.getDate()+30);return dateKey(d);},[]);
const totalDue30=sorted.filter(p=>p._next<=in30).reduce((s,p)=>s+p.amount,0);
const importable=useMemo(()=>entries.filter(e=>e.type==='expense'&&e.recur!=='One-off'&&e.recur!=='Variable'&&!SAVINGS_CATS.has(e.category)&&nextDueFromEntry(e)&&!payments.some(p=>p.entryId===e.id)),[entries,payments]);
function urgencyColor(daysUntil){
if(daysUntil<0)return C.red;
if(daysUntil<=3)return 'rgba(251,113,133,.4)';
if(daysUntil<=7)return 'rgba(251,191,36,.4)';
if(daysUntil<=14)return 'rgba(6,182,212,.3)';
return C.border;
}
function urgencyBadge(daysUntil){
if(daysUntil<0)return <span style={{marginLeft:6,fontSize:9,background:'rgba(251,113,133,.15)',color:C.red,borderRadius:4,padding:'1px 5px',fontWeight:700}}>Overdue</span>;
if(daysUntil<=3)return <span style={{marginLeft:6,fontSize:9,background:'rgba(251,113,133,.15)',color:C.red,borderRadius:4,padding:'1px 5px',fontWeight:700}}>Due in {daysUntil}d</span>;
if(daysUntil<=7)return <span style={{marginLeft:6,fontSize:9,background:'rgba(251,191,36,.15)',color:C.amber,borderRadius:4,padding:'1px 5px',fontWeight:700}}>Due in {daysUntil}d</span>;
if(daysUntil<=14)return <span style={{marginLeft:6,fontSize:9,background:'rgba(6,182,212,.15)',color:C.cyan,borderRadius:4,padding:'1px 5px',fontWeight:700}}>Due in {daysUntil}d</span>;
return null;
}
const perPeriod=p=>{
const pDays=PERIODS.find(x=>x.key===displayPeriod).days;
const daysUntilDue=Math.max(0,Math.round((parseDt(p._next||p.dueDate)-parseDt(todayStr))/86400000));
const periodsLeft=Math.max(1,daysUntilDue/pDays);
const remaining=Math.max(0,p.amount-(p.saved||0));
return remaining/periodsLeft;
};
function markPaid(p){
setPayments(prev=>prev.map(x=>{if(x.id!==p.id)return x;if(x.recur==='One-off')return null;const anchor=x.anchorDate||x.dueDate;return{...x,anchorDate:anchor,dueDate:advanceDueDate(effectiveNextDue(x),x.recur,anchor),saved:0};}).filter(Boolean));
}
function handleAdd(){
if(!form.name||!form.amount||!form.dueDate)return;
setPayments(prev=>[...prev,{...form,amount:Number(form.amount)||0,saved:Number(form.saved)||0,id:Date.now()}]);
setForm(BLANK);setShowAdd(false);
}
function handleSaveEdit(){
if(!editDraft)return;
setPayments(prev=>prev.map(p=>p.id===editingId?{...editDraft,amount:Number(editDraft.amount)||0,saved:Number(editDraft.saved)||0}:p));
setEditingId(null);setEditDraft(null);
}
function importEntry(e){
const next=nextDueFromEntry(e);if(!next)return;
setPayments(prev=>[...prev,{id:Date.now(),name:e.label,amount:Number(e.recur==='Variable'?varRecent(e):e.amount)||0,dueDate:next,recur:e.recur==='Variable'?'Monthly':e.recur,entryId:e.id,saved:0,akahuAccountId:''}]);
}
return(
<div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:20,marginBottom:16}}>
<Row mb={sorted.length>0||showAdd||showImport?12:0}>
<div style={{fontSize:13,fontWeight:700,color:C.t2}}>Upcoming Payments</div>
<div style={{display:'flex',gap:6}}>
{importable.length>0&&<button onClick={()=>{setShowImport(v=>!v);setShowAdd(false);setEditingId(null);}} className={`rb ${showImport?'oo':''}`}>Import</button>}
<button onClick={()=>{setShowAdd(v=>!v);setShowImport(false);setEditingId(null);}} className={`rb ${showAdd?'on':''}`}>+ Add</button>
</div>
</Row>
{showImport&&importable.length>0&&(
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:14,marginBottom:12}}>
<div style={{fontSize:12,fontWeight:700,color:C.t2,marginBottom:10}}>Import from recurring entries</div>
{importable.map(e=>(
<div key={e.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
<div><div style={{fontSize:13,color:C.t1}}>{e.label}</div><div style={{fontSize:11,color:C.t4}}>{fmt(e.recur==='Variable'?varRecent(e):e.amount)} {e.recur.toLowerCase()} · next {nextDueFromEntry(e)}</div></div>
<button onClick={()=>importEntry(e)} className="rb">Import</button>
</div>
))}
</div>
)}
{showAdd&&<PaymentForm value={form} onChange={setForm} onSubmit={handleAdd} onCancel={()=>setShowAdd(false)} submitLabel="Add Payment" akahuBalances={akahuBalances}/>}
{sorted.length===0&&!showAdd&&!showImport&&<div style={{fontSize:13,color:C.t5,fontStyle:'italic',textAlign:'center',padding:'12px 0'}}>No upcoming payments tracked. Add one to stay ahead of bills.</div>}
{sorted.map(p=>{
const daysUntil=Math.round((parseDt(p._next)-parseDt(todayStr))/86400000);
const saved=p.saved||0;
const pct=p.amount>0?Math.min(100,(saved/p.amount)*100):0;
const linkedBal=AKAHU_ENABLED&&p.akahuAccountId?akahuBalances.find(a=>a.id===p.akahuAccountId):null;
if(editingId===p.id&&editDraft){
return <PaymentForm key={p.id} value={editDraft} onChange={setEditDraft} onSubmit={handleSaveEdit} onCancel={()=>{setEditingId(null);setEditDraft(null);}} submitLabel="Save Changes" akahuBalances={akahuBalances}/>;
}
return(
<div key={p.id} style={{background:C.bg,border:`1px solid ${urgencyColor(daysUntil)}`,borderRadius:12,padding:'14px 16px',marginBottom:10}}>
<div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10}}>
<div>
<div style={{fontSize:13,fontWeight:700,color:C.t1}}>{p.name}</div>
<div style={{fontSize:11,color:C.t4,marginTop:2}}>Due {p._next}{urgencyBadge(daysUntil)}</div>
</div>
<div style={{textAlign:'right'}}>
<Mono color={C.green} size={13}>{fmtS(saved)}</Mono>
<div style={{fontSize:10,color:C.t4}}>of {fmtS(p.amount)}</div>
{linkedBal&&<div style={{fontSize:10,color:C.cyan,marginTop:2}}>Live · {linkedBal.name}</div>}
</div>
</div>
<div style={{height:8,background:C.border,borderRadius:4,overflow:'hidden',marginBottom:8}}>
<div style={{height:'100%',width:`${pct}%`,background:`linear-gradient(90deg,${C.green},${C.green}88)`,borderRadius:4,transition:'width .6s ease'}}/>
</div>
<div style={{fontSize:11,color:C.t4,marginBottom:8}}>
{saved>=p.amount
?<span style={{color:C.green,fontWeight:700}}>Fully funded ✓</span>
:`Set aside ${fmt(perPeriod(p))} per ${PWORD[displayPeriod]} · ${pct.toFixed(0)}% · ${fmtS(Math.max(0,p.amount-saved))} to go`
}
</div>
{p.entryId&&(()=>{const linked=entries.find(e=>e.id===p.entryId||String(e.id)===String(p.entryId));return linked?(<div style={{display:'flex',alignItems:'center',gap:6,marginBottom:8,padding:'6px 10px',background:'rgba(110,231,183,.05)',borderRadius:8,border:'1px solid rgba(110,231,183,.1)'}}><span style={{fontSize:10,color:C.t4}}>Linked to</span><span style={{fontSize:10,color:C.t2,fontWeight:600}}>{linked.label}</span><span style={{fontSize:10,color:C.t4}}>· {linked.category} · {linked.recur}</span></div>):null;})()}
<div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
<Mono color={C.t4} size={11}>{pct.toFixed(0)}%</Mono>
<div style={{display:'flex',gap:6}}>
<button onClick={()=>{const amt=Number(prompt(`Add to "${p.name}" ($):`));if(amt>0)setPayments(prev=>prev.map(x=>x.id===p.id?{...x,saved:(x.saved||0)+amt}:x));}} style={{background:'none',border:`1px solid ${C.border}`,borderRadius:5,padding:'2px 7px',color:C.t3,fontSize:10,cursor:'pointer'}}>+ Add</button>
<button onClick={()=>{setEditDraft({...p,amount:String(p.amount),saved:String(p.saved||0)});setEditingId(p.id);setShowAdd(false);setShowImport(false);}} style={{background:'none',border:`1px solid ${C.border}`,borderRadius:5,padding:'2px 7px',color:C.t3,fontSize:10,cursor:'pointer'}}>✎ Edit</button>
<button onClick={()=>markPaid(p)} style={{background:'none',border:`1px solid ${C.border}`,borderRadius:5,padding:'2px 7px',color:C.t3,fontSize:10,cursor:'pointer'}}>✓ Paid</button>
<button onClick={()=>setPayments(prev=>prev.filter(x=>x.id!==p.id))} style={{background:'none',border:'none',color:C.t5,cursor:'pointer',fontSize:13}}>×</button>
</div>
</div>
</div>
);
})}
{(()=>{const totalPerPeriod=payments.filter(p=>(p.saved||0)<p.amount).reduce((s,p)=>s+perPeriod({...p,_next:effectiveNextDue(p)}),0);return payments.length>0&&totalPerPeriod>0&&(
<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',background:C.bg,border:`1px solid ${C.border}`,borderRadius:10,padding:'10px 14px',marginBottom:8}}>
<div style={{fontSize:12,color:C.t3,fontWeight:600}}>Total to set aside</div>
<div style={{display:'flex',alignItems:'center',gap:6}}>
<Mono color={C.green} size={13}>{fmt(totalPerPeriod)}</Mono>
<span style={{fontSize:11,color:C.t4}}>per {PWORD[displayPeriod]}</span>
</div>
</div>
);})()}
{sorted.length>0&&(
<div style={{background:'rgba(99,102,241,.08)',border:`1px solid rgba(99,102,241,.2)`,borderRadius:10,padding:'10px 14px',display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:4}}>
<span style={{fontSize:12,color:C.t3}}>Due in next 30 days</span>
<Mono color={C.t1} size={14}>{fmt(totalDue30)}</Mono>
</div>
)}
</div>
);
}

// ── MORTGAGE ──────────────────────────────────────────────────
const DEFAULT_MORT={principal:500000,annualRate:6.5,termYears:30,startDate:"2025-01-01",fixedUntil:""};
const DEFAULT_LOAN_CFG={startDate:"2025-01-01",termYears:30,paymentFrequency:"fortnightly",atRefix:"keepEndDate"};

function portionRateAlert(p){
if(!p.fixedUntil)return null;
const expiry=parseDt(p.fixedUntil),daysLeft=Math.round((expiry-parseDt(todayStr))/(1000*60*60*24));
if(daysLeft<0)return null; // handled by the "Fixed term ended" banner on the portion
if(daysLeft<=90)return{color:C.red,icon:"🔔",title:`${p.label} — fixed rate expiring soon`,msg:`${daysLeft} days left · ${p.fixedUntil}`};
if(daysLeft<=180)return{color:C.amber,icon:"📅",title:`${p.label} — fixed rate expiring in ${daysLeft} days`,msg:`Expires ${p.fixedUntil}`};
return null;
}

function fixedTermEnded(p,loanCfg){
if(!p.fixedUntil)return false;
const fu=parseDt(p.fixedUntil);if(fu>=parseDt(todayStr))return false;
const start=parseDt(loanCfg.startDate);
return!(p.rateChanges||[]).some(rc=>mortgageEventDate(rc,start)>=fu);
}
function PortionDetail({portion,loanCfg,updatePortion,akahuBalances=[],state=null,rateFormRequest=null}){
const[showRF,setShowRF]=useState(false);
const[showLF,setShowLF]=useState(false);
const[newRate,setNewRate]=useState({date:todayStr,rate:''});
const[newLump,setNewLump]=useState({date:todayStr,amount:'',note:''});
useEffect(()=>{if(rateFormRequest){setShowRF(true);setNewRate(r=>({...r,date:rateFormRequest.date||r.date}));}},[rateFormRequest]);
const start=parseDt(loanCfg.startDate);
const rateChanges=(portion.rateChanges||[]).map((rc,i)=>({rc,i,date:mortgageEventDate(rc,start)})).sort((a,b)=>a.date-b.date);
const lumpSums=(portion.lumpSums||[]).map((l,i)=>({l,i,date:mortgageEventDate(l,start)})).sort((a,b)=>a.date-b.date);
const freqInfo=PAY_FREQS[payFreq(loanCfg.paymentFrequency)];
const fmtDay=d=>`${d.getDate()} ${MON_SHORT[d.getMonth()]} ${d.getFullYear()}`;
const lbl={fontSize:11,color:C.t3,display:"block",marginBottom:4};
return(
<div style={{borderTop:`1px solid ${C.border}`,paddingTop:10,marginTop:10}}>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
<div><label style={lbl}>Principal ($)</label><input className="fi" type="text" inputMode="decimal" value={portion.principal} onFocus={e=>e.target.select()} onChange={e=>updatePortion(portion.id,p=>({...p,principal:typed(e)}))} style={{padding:"8px 12px"}}/></div>
<div><label style={lbl}>Starting rate (%)</label><input className="fi" type="text" inputMode="decimal" value={portion.annualRate} onFocus={e=>e.target.select()} onChange={e=>updatePortion(portion.id,p=>({...p,annualRate:typed(e)}))} style={{padding:"8px 12px"}}/></div>
</div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:14}}>
<div><label style={lbl}>Fixed until</label><input className="fi" type="date" value={portion.fixedUntil||''} onChange={e=>updatePortion(portion.id,p=>({...p,fixedUntil:e.target.value}))} style={{padding:"8px 12px"}}/></div>
<div><label style={lbl}>Repayment per payment ($)</label><input className="fi" type="text" inputMode="decimal" placeholder={state?`${state.repayment.toFixed(2)} (${state.repaymentSource==="manual"?"calculated":state.repaymentSource})`:"auto"} value={portion.repaymentOverride??''} onFocus={e=>e.target.select()} onChange={e=>updatePortion(portion.id,p=>({...p,repaymentOverride:typed(e)}))} style={{padding:"8px 12px"}}/></div>
</div>
<div style={{fontSize:10,color:C.t4,marginTop:-8,marginBottom:14}}>Leave blank to use the repayment detected from your linked account, or one calculated for the remaining term. Paid {freqInfo.adj.toLowerCase()}.</div>
{AKAHU_ENABLED&&<div style={{marginTop:10,marginBottom:14}}>
<label style={{fontSize:11,color:C.t3,display:'block',marginBottom:4}}>Link to Akahu account (auto-updates balance)</label>
<select className="fi" value={portion.akahuAccountId||''} onChange={e=>updatePortion(portion.id,p=>({...p,akahuAccountId:e.target.value}))} style={{padding:'8px 12px'}}>
<option value=''>— not linked —</option>
{akahuBalances.map(a=><option key={a.id} value={a.id}>{a.name} — ${Math.abs(a.balance||0).toLocaleString('en-NZ',{minimumFractionDigits:2,maximumFractionDigits:2})}</option>)}
</select>
</div>}
<div style={{marginBottom:14}}>
<div style={{fontSize:12,fontWeight:700,color:C.t2,marginBottom:6}}>Offset</div>
{AKAHU_ENABLED&&akahuBalances.length>0&&<div style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:8}}>{akahuBalances.filter(a=>a.id!==portion.akahuAccountId&&(a.balance||0)>0).map(a=>{const on=(portion.offsetAccountIds||[]).includes(a.id);return <button key={a.id} onClick={()=>updatePortion(portion.id,p=>({...p,offsetAccountIds:on?(p.offsetAccountIds||[]).filter(x=>x!==a.id):[...(p.offsetAccountIds||[]),a.id]}))} className={`rb ${on?'on':''}`} style={{fontSize:11,padding:'4px 8px'}}>{a.name} {fmtS(a.balance||0)}</button>;})}</div>}
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
<div><label style={lbl}>Manual offset balance ($)</label><input className="fi" type="text" inputMode="decimal" placeholder="0" value={portion.offsetManual??''} onFocus={e=>e.target.select()} onChange={e=>updatePortion(portion.id,p=>({...p,offsetManual:typed(e)}))} style={{padding:"8px 12px"}}/></div>
<div><label style={lbl}>Offset change per month ($)</label><input className="fi" type="text" inputMode="decimal" placeholder="0" value={portion.offsetMonthlyChange??''} onFocus={e=>e.target.select()} onChange={e=>updatePortion(portion.id,p=>({...p,offsetMonthlyChange:typed(e)}))} style={{padding:"8px 12px"}}/></div>
</div>
<div style={{fontSize:10,color:C.t4,marginTop:4}}>Interest is charged on the loan balance minus the offset. The offset stays the same in projections unless you enter a monthly change.</div>
</div>
<div style={{marginBottom:16}}>
<Row mb={10}><div style={{fontSize:12,fontWeight:700,color:C.t2}}>Rate Changes</div><button onClick={()=>setShowRF(s=>!s)} className={`rb ${showRF?"oo":""}`}>+ Add</button></Row>
{showRF&&(
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:10,padding:14,marginBottom:10}}>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
<div><label style={lbl}>Date of rate change</label><input className="fi" type="date" value={newRate.date} onChange={e=>setNewRate(r=>({...r,date:e.target.value}))} style={{padding:"8px 12px"}}/></div>
<div><label style={lbl}>New rate (%)</label><input className="fi" type="text" inputMode="decimal" placeholder="e.g. 5.49" value={newRate.rate} onFocus={e=>e.target.select()} onChange={e=>setNewRate(r=>({...r,rate:typed(e)}))} style={{padding:"8px 12px"}}/></div>
</div>
<GradBtn onClick={()=>{if(!newRate.date||newRate.rate===''||!isFinite(Number(newRate.rate)))return;updatePortion(portion.id,p=>({...p,rateChanges:[...(p.rateChanges||[]),{id:Date.now(),date:newRate.date,rate:newRate.rate}].sort((a,b)=>mortgageEventDate(a,start)-mortgageEventDate(b,start))}));setNewRate({date:todayStr,rate:''});setShowRF(false);}}>Add Rate Change</GradBtn>
</div>
)}
{rateChanges.length===0&&<div style={{fontSize:12,color:C.t5,fontStyle:"italic"}}>No rate changes — running at {Number(portion.annualRate)||0}% for full term.</div>}
{rateChanges.map(({rc,i,date})=>(
<div key={rc.id||i} style={{display:"flex",alignItems:"center",justifyContent:"space-between",background:C.bg,border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 12px",marginBottom:6}}>
<div><span style={{fontSize:12,fontWeight:600,color:C.amber}}>{Number(rc.rate)}% p.a.</span><span style={{fontSize:11,color:C.t4,marginLeft:8}}>from {fmtDay(date)}</span></div>
<button onClick={()=>updatePortion(portion.id,p=>({...p,rateChanges:(p.rateChanges||[]).filter((_,j)=>j!==i)}))} style={{background:"none",border:"none",color:C.t4,cursor:"pointer",fontSize:16}}>×</button>
</div>
))}
</div>
<div>
<Row mb={10}><div style={{fontSize:12,fontWeight:700,color:C.t2}}>Lump Sum Payments</div><button onClick={()=>setShowLF(s=>!s)} className={`rb ${showLF?"on":""}`} style={showLF?{color:C.purple,borderColor:C.purple,background:"rgba(167,139,250,.15)"}:{}}>+ Add</button></Row>
{showLF&&(
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:10,padding:14,marginBottom:10}}>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
<div><label style={lbl}>Date of payment</label><input className="fi" type="date" value={newLump.date} onChange={e=>setNewLump(l=>({...l,date:e.target.value}))} style={{padding:"8px 12px"}}/></div>
<div><label style={lbl}>Amount ($)</label><input className="fi" type="text" inputMode="decimal" placeholder="e.g. 10000" value={newLump.amount} onFocus={e=>e.target.select()} onChange={e=>setNewLump(l=>({...l,amount:typed(e)}))} style={{padding:"8px 12px"}}/></div>
</div>
<div style={{marginBottom:10}}><label style={lbl}>Note (optional)</label><input className="fi" placeholder="e.g. Tax refund" value={newLump.note} onChange={e=>setNewLump(l=>({...l,note:e.target.value}))} style={{padding:"8px 12px"}}/></div>
<GradBtn onClick={()=>{if(!newLump.date||!(Number(newLump.amount)>0))return;updatePortion(portion.id,p=>({...p,lumpSums:[...(p.lumpSums||[]),{id:Date.now(),date:newLump.date,amount:newLump.amount,note:newLump.note}]}));setNewLump({date:todayStr,amount:'',note:''});setShowLF(false);}}>Add Lump Sum</GradBtn>
</div>
)}
{lumpSums.length===0&&<div style={{fontSize:12,color:C.t5,fontStyle:"italic"}}>No lump sums recorded yet.</div>}
{lumpSums.map(({l,i,date})=>(
<div key={l.id||i} style={{display:"flex",alignItems:"center",justifyContent:"space-between",background:C.bg,border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 12px",marginBottom:6}}>
<div><Mono color={C.purple} size={12}>{fmt(Number(l.amount)||0)}</Mono><span style={{fontSize:11,color:C.t4,marginLeft:8}}>{fmtDay(date)}</span>{l.note&&<span style={{fontSize:11,color:C.t3,marginLeft:6}}>· {l.note}</span>}</div>
<button onClick={()=>updatePortion(portion.id,p=>({...p,lumpSums:(p.lumpSums||[]).filter((_,j)=>j!==i)}))} style={{background:"none",border:"none",color:C.t4,cursor:"pointer",fontSize:16}}>×</button>
</div>
))}
</div>
</div>
);
}

// ── REFIX PLANNER ──────────────────────────────────────────────
const REFIX_TERMS=[{k:'floating',l:'Floating',m:0},{k:'m6',l:'6 months',m:6},{k:'y1',l:'1 year',m:12},{k:'m18',l:'18 months',m:18},{k:'y2',l:'2 years',m:24},{k:'y3',l:'3 years',m:36},{k:'y5',l:'5 years',m:60}];
const DEFAULT_REFIX_OPTIONS=[{splits:[{term:'y1',value:'100',unit:'%'}]},{splits:[{term:'y2',value:'100',unit:'%'}]},{splits:[{term:'y1',value:'50',unit:'%'},{term:'y5',value:'50',unit:'%'}]}];
const addMonthsD=(d,n)=>{const x=new Date(d);const day=x.getDate();x.setDate(1);x.setMonth(x.getMonth()+n);x.setDate(Math.min(day,new Date(x.getFullYear(),x.getMonth()+1,0).getDate()));return x;};
function refixDateOf(p,state){const t=parseDt(todayStr);const fu=p.fixedUntil?parseDt(p.fixedUntil):null;return fu&&fu>t?fu:state.nextPaymentDate;}
// One refix option: each split is its own loan from the refix date, repayment set to finish by the loan end.
function evaluateRefixOption(option,{balanceAtRefix,refix,state,rates}){
const freq=state.freq,ppy=PAY_FREQS[freq].ppy;
let k=0;while(k<5000&&addPayPeriods(state.nextPaymentDate,freq,k)<=refix)k++;
const first=addPayPeriods(state.nextPaymentDate,freq,k);
const horizon=addMonthsD(refix,24);
const splits=option.splits.map(sp=>{
const term=REFIX_TERMS.find(t=>t.k===sp.term)||REFIX_TERMS[0];
const amount=sp.unit==='%'?balanceAtRefix*(Number(sp.value)||0)/100:Number(sp.value)||0;
const rateStr=rates[term.k];const rate=rateStr==null||String(rateStr).trim()===''?null:Number(rateStr);
return{term,amount,rate};
});
const missing=splits.filter(s=>s.rate==null||!isFinite(s.rate)).map(s=>s.term.l);
const total=splits.reduce((a,s)=>a+s.amount,0);
if(missing.length)return{splits,total,missing};
const n=countPayments(first,freq,state.endDate);
let repayment=0,interest24=0,interest24Up=0;
splits.forEach(sp=>{
if(sp.amount<=0)return;
const pmt=annuityPayment(sp.amount,sp.rate,freq,n);
const base={balance:sp.amount,annualRate:sp.rate,repayment:pmt,freq,firstPayment:first,accrueFrom:refix,endDate:state.endDate,atRefix:'keepEndDate'};
const sum24=sc=>sc.filter(e=>e.date<=horizon).reduce((a,e)=>a+e.interest,0);
repayment+=pmt*ppy/26;
interest24+=sum24(runMortgageSchedule(base));
// rates 1% higher when this term ends (floating moves straight away)
interest24Up+=sum24(runMortgageSchedule({...base,rateChanges:[{date:addMonthsD(refix,sp.term.m),rate:sp.rate+1}]}));
});
return{splits,total,missing,repayment,interest24,interest24Up};
}
function RefixPlanner({portion,state,schedule,rates,setRates,ratesEnteredAt,updatePortion,splitPortion}){
const today=parseDt(todayStr);
const daysToFix=portion.fixedUntil?daysBetween(today,parseDt(portion.fixedUntil)):null;
const[open,setOpen]=useState(daysToFix!=null&&daysToFix>=0&&daysToFix<=90);
const refix=refixDateOf(portion,state);
const balanceAtRefix=balanceAtDate(schedule,state.balance,refix);
const options=portion.refixPlan?.options||DEFAULT_REFIX_OPTIONS;
const setOptions=fn=>updatePortion(portion.id,p=>({...p,refixPlan:{...(p.refixPlan||{}),options:fn(p.refixPlan?.options||DEFAULT_REFIX_OPTIONS)}}));
const results=options.map(o=>evaluateRefixOption(o,{balanceAtRefix,refix,state,rates}));
const valid=results.map((r,i)=>({r,i})).filter(x=>!x.r.missing.length&&x.r.interest24!=null);
const best=valid.length?valid.reduce((a,b)=>b.r.interest24<a.r.interest24?b:a).i:null;
const ratesAge=ratesEnteredAt?daysBetween(parseDt(ratesEnteredAt.slice(0,10)),today):null;
const apply=i=>{
const r=results[i];const parts=r.splits.filter(s=>s.amount>0);if(!parts.length)return;
const date=dateKey(refix);
if(parts.length===1){const sp=parts[0];updatePortion(portion.id,p=>({...p,rateChanges:[...(p.rateChanges||[]),{id:Date.now(),date,rate:String(sp.rate)}],fixedUntil:sp.term.m>0?dateKey(addMonthsD(refix,sp.term.m)):''}));return;}
if(!window.confirm(`Split "${portion.label}" into ${parts.length} portions on ${date}?\n\n${parts.map(sp=>`${sp.term.l} at ${sp.rate}%: ${fmt(sp.amount)}`).join('\n')}\n\nEach new portion keeps this portion's history, scaled to its share.`))return;
splitPortion(portion.id,parts.map(sp=>({fraction:sp.amount/r.total,label:sp.term.l,rate:sp.rate,date,fixedUntil:sp.term.m>0?dateKey(addMonthsD(refix,sp.term.m)):'',floating:sp.term.m===0})));
};
const cell={padding:'6px 4px',fontSize:12,textAlign:'right',fontFamily:F.mono};
return(
<div style={{marginTop:10,borderTop:`1px solid ${C.border}`,paddingTop:8}}>
<div onClick={()=>setOpen(v=>!v)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer'}}>
<div style={{fontSize:12,fontWeight:700,color:daysToFix!=null&&daysToFix>=0&&daysToFix<=90?C.amber:C.t2}}>Refix planner <span style={{fontWeight:400,color:C.t4}}>· {portion.fixedUntil&&daysToFix>=0?`refix ${portion.fixedUntil} (${daysToFix} days)`:'floating or expired: refix now'} · {fmtS(balanceAtRefix)}</span></div>
<span style={{color:C.t4,fontSize:13,transform:open?'rotate(180deg)':'none'}}>▾</span>
</div>
{open&&<div style={{marginTop:10}}>
<div style={{fontSize:11,color:C.t3,marginBottom:6}}>Your bank's current rates (%) <span style={{color:ratesAge!=null&&ratesAge>14?C.amber:C.t5}}>{ratesAge==null?'· not entered yet':`· entered ${ratesAge} day${ratesAge===1?'':'s'} ago`}</span></div>
<div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:6,marginBottom:12}}>
{REFIX_TERMS.map(t=><div key={t.k}><label style={{fontSize:9,color:C.t4,display:'block',marginBottom:2}}>{t.l}</label><input className="fi" type="text" inputMode="decimal" value={rates[t.k]??''} onFocus={e=>e.target.select()} onChange={e=>setRates(t.k,typed(e))} style={{padding:'5px 8px',fontSize:13}}/></div>)}
</div>
{options.map((o,oi)=>(
<div key={oi} style={{background:C.card,border:`1px solid ${best===oi?C.green:C.border}`,borderRadius:10,padding:10,marginBottom:8}}>
<Row mb={6}><div style={{fontSize:12,fontWeight:700,color:C.t2}}>Option {String.fromCharCode(65+oi)}</div>{options.length>1&&<button onClick={()=>setOptions(os=>os.filter((_,j)=>j!==oi))} style={{background:'none',border:'none',color:C.t5,cursor:'pointer'}}>×</button>}</Row>
{o.splits.map((sp,si)=>(
<div key={si} style={{display:'grid',gridTemplateColumns:'1.3fr 1fr .7fr auto',gap:6,marginBottom:6}}>
<select className="fi" value={sp.term} onChange={e=>setOptions(os=>os.map((x,j)=>j!==oi?x:{...x,splits:x.splits.map((y,k)=>k!==si?y:{...y,term:e.target.value})}))} style={{padding:'5px 8px',fontSize:13}}>{REFIX_TERMS.map(t=><option key={t.k} value={t.k}>{t.l}</option>)}</select>
<input className="fi" type="text" inputMode="decimal" value={sp.value} onFocus={e=>e.target.select()} onChange={e=>setOptions(os=>os.map((x,j)=>j!==oi?x:{...x,splits:x.splits.map((y,k)=>k!==si?y:{...y,value:typed(e)})}))} style={{padding:'5px 8px',fontSize:13}}/>
<select className="fi" value={sp.unit} onChange={e=>setOptions(os=>os.map((x,j)=>j!==oi?x:{...x,splits:x.splits.map((y,k)=>k!==si?y:{...y,unit:e.target.value})}))} style={{padding:'5px 6px',fontSize:13}}><option value="%">%</option><option value="$">$</option></select>
<button onClick={()=>setOptions(os=>os.map((x,j)=>j!==oi?x:{...x,splits:x.splits.filter((_,k)=>k!==si)}))} disabled={o.splits.length<=1} style={{background:'none',border:'none',color:C.t5,cursor:'pointer'}}>×</button>
</div>))}
{o.splits.length<3&&<button onClick={()=>setOptions(os=>os.map((x,j)=>j!==oi?x:{...x,splits:[...x.splits,{term:'y2',value:'0',unit:'%'}]}))} style={{background:'none',border:'none',color:C.t4,fontSize:11,cursor:'pointer',padding:0}}>+ split</button>}
{Math.abs(results[oi].total-balanceAtRefix)>1&&<div style={{fontSize:10,color:C.amber,marginTop:4}}>Splits add to {fmtS(results[oi].total)} of {fmtS(balanceAtRefix)}</div>}
</div>))}
{options.length<3&&<button onClick={()=>setOptions(os=>[...os,{splits:[{term:'y1',value:'100',unit:'%'}]}])} className="rb" style={{fontSize:11,marginBottom:10}}>+ Option</button>}
<div style={{overflowX:'auto'}}>
<table style={{width:'100%',borderCollapse:'collapse'}}>
<thead><tr><th style={{...cell,textAlign:'left',color:C.t4,fontFamily:F.sans,fontWeight:600}}/>{results.map((_,i)=><th key={i} style={{...cell,color:best===i?C.green:C.t3,fontFamily:F.sans}}>{String.fromCharCode(65+i)}{best===i?' ✓':''}</th>)}</tr></thead>
<tbody>
{[{l:'Per fortnight',f:r=>fmt(r.repayment)},{l:'Interest, 24 months',f:r=>fmtS(r.interest24),hl:true},{l:'…if rates +1% at term end',f:r=>fmtS(r.interest24Up)}].map(row=>(
<tr key={row.l} style={{borderTop:`1px solid ${C.border}`}}><td style={{...cell,textAlign:'left',color:C.t3,fontFamily:F.sans}}>{row.l}</td>
{results.map((r,i)=><td key={i} style={{...cell,color:row.hl&&best===i?C.green:C.t1,fontWeight:row.hl&&best===i?700:400}}>{r.missing.length?<span style={{fontSize:10,color:C.amber,fontFamily:F.sans}}>enter {r.missing[0]}</span>:row.f(r)}</td>)}</tr>))}
<tr><td/>{results.map((r,i)=><td key={i} style={{...cell,textAlign:'right'}}><button disabled={!!r.missing.length} onClick={()=>apply(i)} className="rb" style={{fontSize:11,padding:'3px 8px'}}>Apply</button></td>)}</tr>
</tbody></table>
</div>
<div style={{fontSize:10,color:C.t5,marginTop:6,lineHeight:1.5}}>Each split gets a repayment that finishes by your loan's end date. Interest is over the 24 months from the refix date. The lowest 24-month interest is highlighted; it isn't a recommendation.</div>
</div>}
</div>
);
}
// ── PAY DOWN OR INVEST ─────────────────────────────────────────
function PayDownOrInvest({portions,portionStates,plan}){
const[open,setOpen]=useState(false);
const thisYear=parseDt(todayStr).getFullYear();
const defaultPid=useMemo(()=>{const s=[...portionStates].filter(x=>x.state.balance>0).sort((a,b)=>b.state.currentRate-a.state.currentRate)[0];return s?s.id:null;},[portionStates]);
const[inp,setInp]=useState({extra:'100',horizon:'',pid:null});
const pid=inp.pid??defaultPid;
const horizonYear=cfgNum(inp.horizon,plan&&plan.freedomYear?plan.freedomYear:thisYear+10);
const res=useMemo(()=>{
const entry=portionStates.find(x=>x.id===pid);if(!entry||!plan)return null;
const st=entry.state,ppy=PAY_FREQS[st.freq].ppy;
const extraPP=cfgNum(inp.extra,100)*26/ppy;
const infl=(plan.inflationPct||0)/100;
const today=parseDt(todayStr);
const H=new Date(today);H.setFullYear(H.getFullYear()+Math.max(0,horizonYear-thisYear));
const years=(H-today)/DAY_MS/365.25;
const defl=Math.pow(1+infl,years);
const others=portionStates.filter(x=>x.id!==pid).reduce((s,x)=>s+balanceAtDate(buildForwardSchedule(x.state),x.state.balance,H),0);
const simulate=(extra,investExtra,realReturn)=>{
const sched=buildForwardSchedule(st,extra);
const nominal=(1+realReturn)*(1+infl)-1;
const last=sched[sched.length-1];const payoff=last&&last.balance<=0?last.date:null;const freed=last?last.repayment+extra:st.repayment+extra;
let inv=0,prev=today;
for(let k=0;k<20000;k++){const d=addPayPeriods(st.nextPaymentDate,st.freq,k);if(d>H)break;
inv*=Math.pow(1+nominal,daysBetween(prev,d)/365);prev=d;
const paidOff=payoff&&d>payoff;
// the final payment only clears what's owed; the rest of that payment is invested
const leftover=payoff&&d.getTime()===payoff.getTime()?Math.max(0,last.repayment+extra-last.payment):0;
inv+=(investExtra?extraPP:0)+(paidOff?freed:0)+leftover;}
inv*=Math.pow(1+nominal,Math.max(0,daysBetween(prev,H))/365);
const mort=balanceAtDate(sched,st.balance,H)+others;
return{inv:inv/defl,mort:mort/defl,net:(inv-mort)/defl,payoff};
};
const r=plan.r;
const A=simulate(extraPP,false,r),B=simulate(0,true,r);
// break-even: the real return at which both options end level
let lo=-0.05,hi=0.2;for(let it=0;it<60;it++){const mid=(lo+hi)/2;const d=simulate(extraPP,false,mid).net-simulate(0,true,mid).net;if(d>0)lo=mid;else hi=mid;}
// the rate is charged every payment, so its true yearly cost is a little higher
const effectiveRate=Math.pow(1+st.currentRate/100/ppy,ppy)-1;
const realMortgage=(1+effectiveRate)/(1+infl)-1;
return{A,B,diff:A.net-B.net,breakEven:(lo+hi)/2,realMortgage,rate:st.currentRate,effectiveRate,r,years,offset:st.offsetBalance};
},[portionStates,pid,inp.extra,horizonYear,plan,thisYear]);
const lbl={fontSize:10,color:C.t3,display:'block',marginBottom:4};
return(
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:'12px 14px',marginTop:16}}>
<div onClick={()=>setOpen(v=>!v)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer'}}>
<div style={{fontSize:12,fontWeight:700,color:C.t2}}>Pay down or invest?</div>
<span style={{color:C.t4,fontSize:13,transform:open?'rotate(180deg)':'none'}}>▾</span>
</div>
{open&&<div style={{marginTop:10}}>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1.3fr',gap:8,marginBottom:10}}>
<div><label style={lbl}>Extra per fortnight ($)</label><input className="fi" type="text" inputMode="decimal" value={inp.extra} onFocus={e=>e.target.select()} onChange={e=>setInp(i=>({...i,extra:typed(e)}))} style={{padding:'6px 10px'}}/></div>
<div><label style={lbl}>Horizon (year)</label><input className="fi" type="text" inputMode="numeric" placeholder={String(horizonYear)} value={inp.horizon} onFocus={e=>e.target.select()} onChange={e=>setInp(i=>({...i,horizon:typed(e)}))} style={{padding:'6px 10px'}}/></div>
<div><label style={lbl}>Portion</label><select className="fi" value={pid??''} onChange={e=>setInp(i=>({...i,pid:Number(e.target.value)}))} style={{padding:'6px 10px'}}>{portions.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></div>
</div>
{!plan&&<div style={{fontSize:11,color:C.t5}}>Set up your Freedom date on the Net Worth tab first.</div>}
{res&&<>
<div style={{fontSize:10,color:C.t4,marginBottom:6}}>At {horizonYear}{plan.freedomYear===horizonYear?' (your Freedom date)':''}, in today's dollars</div>
<table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
<thead><tr><th/><th style={{textAlign:'right',color:C.t3,fontWeight:600,padding:'4px'}}>Pay mortgage</th><th style={{textAlign:'right',color:C.t3,fontWeight:600,padding:'4px'}}>Invest</th></tr></thead>
<tbody>{[{l:'Mortgage balance',a:-res.A.mort,b:-res.B.mort},{l:'Investments',a:res.A.inv,b:res.B.inv},{l:'Net position',a:res.A.net,b:res.B.net,bold:true}].map(r=>(
<tr key={r.l} style={{borderTop:`1px solid ${C.border}`}}><td style={{padding:'5px 4px',color:C.t2,fontWeight:r.bold?700:400}}>{r.l}</td>
{[r.a,r.b].map((v,i)=><td key={i} style={{padding:'5px 4px',textAlign:'right',fontFamily:F.mono,color:r.bold?C.t1:C.t2,fontWeight:r.bold?700:400}}>{v<0?'−':''}{fmtS(Math.abs(v))}</td>)}</tr>))}</tbody>
</table>
<div style={{fontSize:12,color:C.t1,marginTop:8}}>{Math.abs(res.diff)<1?'Both end level.':`${res.diff>0?'Paying the mortgage':'Investing'} ends ${fmtS(Math.abs(res.diff))} ahead.`}{res.A.payoff&&<span style={{color:C.t4}}> · Loan paid off {MON_SHORT[res.A.payoff.getMonth()]} {res.A.payoff.getFullYear()} with the extra.</span>}</div>
<div style={{fontSize:11,color:C.t3,marginTop:6,lineHeight:1.5}}>Break-even return: <strong style={{color:C.t1}}>{(res.breakEven*100).toFixed(2)}%</strong> real ({res.rate}% mortgage rate is {(res.effectiveRate*100).toFixed(2)}% a year once charged each payment, {(res.realMortgage*100).toFixed(2)}% after inflation).{res.offset>0&&Math.abs(res.breakEven-res.realMortgage)>0.0005&&<span style={{color:C.t4}}> Lower because your {fmtS(res.offset)} offset already makes the last {fmtS(res.offset)} of the loan interest-free.</span>}</div>
<div style={{fontSize:11,color:C.t2,marginTop:4,lineHeight:1.5}}>Paying the mortgage is a guaranteed {(res.realMortgage*100).toFixed(2)}% return; investing is expected to return {(res.r*100).toFixed(2)}% with market risk.</div>
<div style={{fontSize:10,color:C.t5,marginTop:6,lineHeight:1.5}}>Real returns, after inflation. Investing uses your Freedom date assumptions (after fees and tax). Once a loan is paid off, its repayment is invested in both options.</div>
</>}
</div>}
</div>
);
}
// ── ASSET ALLOCATION ───────────────────────────────────────────
const GROWTH_PRESETS=[{l:'Conservative',v:20},{l:'Moderate',v:40},{l:'Balanced',v:60},{l:'Growth',v:80},{l:'Aggressive',v:95}];
function AllocationCard({assets,updateAsset,retirementCfg,setRetirementCfg}){
const[open,setOpen]=useState(false);
const ff=assets.filter(a=>a.splitCategory==='freedom_fund'||a.isKiwiSaver);
const target=cfgNum(retirementCfg.targetGrowthPct,null);
const split=list=>{const w=list.filter(a=>a.growthPct!=null&&String(a.growthPct).trim()!==''&&num(a.value)>0);const tot=w.reduce((s,a)=>s+num(a.value),0);return{total:tot,growth:tot>0?w.reduce((s,a)=>s+num(a.value)*Number(a.growthPct),0)/tot:null,missing:list.length-w.length};};
const all=split(ff),acc=split(ff.filter(a=>!a.isKiwiSaver)),ks=split(ff.filter(a=>a.isKiwiSaver));
const gap=all.growth!=null&&target!=null?all.growth-target:0;
const bar=(lbl,sp)=>sp.growth==null?null:(
<div key={lbl} style={{marginBottom:10}}>
<div style={{display:'flex',justifyContent:'space-between',fontSize:11,color:C.t3,marginBottom:3}}><span>{lbl} <span style={{color:C.t5}}>{fmtS(sp.total)}</span></span><span><span style={{color:C.green}}>{fmtN(Math.round(sp.growth*10)/10)}% growth</span> · {fmtN(Math.round((100-sp.growth)*10)/10)}% defensive</span></div>
<div style={{position:'relative',height:10,background:'rgba(6,182,212,.35)',borderRadius:5,overflow:'hidden'}}><div style={{height:'100%',width:`${sp.growth}%`,background:C.green}}/></div>
{target!=null&&<div style={{position:'relative',height:0}}><div style={{position:'absolute',left:`${target}%`,top:-12,width:2,height:14,background:C.amber}}/></div>}
</div>);
return(
<div className="card" style={{marginTop:-12}}>
<div onClick={()=>setOpen(v=>!v)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer'}}>
<div><div style={{fontSize:13,fontWeight:700,color:C.t1}}>Asset allocation</div><div style={{fontSize:11,color:C.t4,marginTop:2}}>{all.growth==null?'Set a growth % on your Freedom Fund assets':`${fmtN(Math.round(all.growth*10)/10)}% growth${target!=null?` vs ${fmtN(target)}% target`:''}`}</div></div>
<span style={{color:C.t4,fontSize:16,transform:open?'rotate(180deg)':'none',transition:'transform .2s'}}>▾</span>
</div>
{open&&<div style={{borderTop:`1px solid ${C.border}`,marginTop:14,paddingTop:14}}>
{bar('All',all)}{bar('Accessible',acc)}{bar('KiwiSaver',ks)}
{all.growth!=null&&Math.abs(gap)>5&&<div style={{fontSize:12,color:C.amber,marginBottom:10}}>{fmtN(Math.round(Math.abs(gap)*10)/10)} points {gap>0?'above':'below'} target: about {fmtS(Math.abs(gap)/100*all.total)} to move to {gap>0?'defensive':'growth'}</div>}
{all.missing>0&&<div style={{fontSize:10,color:C.t5,marginBottom:10}}>{all.missing} asset{all.missing===1?'':'s'} without a growth % aren't counted.</div>}
<div style={{display:'flex',alignItems:'center',gap:8,marginBottom:12}}><label style={{fontSize:11,color:C.t3}}>Target growth %</label><input className="fi" type="text" inputMode="decimal" placeholder="e.g. 80" value={retirementCfg.targetGrowthPct??''} onFocus={e=>e.target.select()} onChange={e=>setRetirementCfg(c=>({...c,targetGrowthPct:typed(e)}))} style={{padding:'5px 8px',width:70}}/></div>
{ff.map(a=>{const g=a.growthPct==null?'':String(a.growthPct);const preset=GROWTH_PRESETS.find(p=>String(p.v)===g);const sel=g===''?'':preset?String(preset.v):'custom';return(
<div key={a.id} style={{display:'grid',gridTemplateColumns:'1.4fr 1.2fr .7fr',gap:6,alignItems:'center',marginBottom:6}}>
<div style={{fontSize:12,color:C.t2,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{a.label}{a.isKiwiSaver&&<span style={{fontSize:9,color:C.cyan}}> KS</span>} <span style={{color:C.t5,fontSize:10}}>{fmtS(num(a.value))}</span></div>
<select className="fi" value={sel} onChange={e=>{const v=e.target.value;updateAsset(a.id,'growthPct',v==='custom'?(g||'50'):v);}} style={{padding:'5px 8px',fontSize:12}}><option value="">— not set —</option>{GROWTH_PRESETS.map(p=><option key={p.v} value={String(p.v)}>{p.l} {p.v}</option>)}<option value="custom">Custom</option></select>
<input className="fi" type="text" inputMode="decimal" value={g} placeholder="%" disabled={sel!=='custom'} onFocus={e=>e.target.select()} onChange={e=>updateAsset(a.id,'growthPct',typed(e))} style={{padding:'5px 8px',fontSize:12,opacity:sel==='custom'?1:.5}}/>
</div>);})}
{!ff.length&&<div style={{fontSize:11,color:C.t5}}>Tag assets as Freedom Fund (or KiwiSaver) in edit mode.</div>}
</div>}
</div>
);
}

// ── HOME EQUITY BREAKDOWN ──────────────────────────────────────
// Which Net Worth asset is the home: the one chosen in loan settings, else the asset the loans offset,
// else a 'valuable liability' asset, else one labelled home/house.
function findHouseAsset(assets,liabilities,loanCfg){
return assets.find(a=>loanCfg.houseAssetId&&String(a.id)===String(loanCfg.houseAssetId))
||assets.find(a=>liabilities.some(l=>l.offsetsAssetId&&String(l.offsetsAssetId)===String(a.id)))
||assets.find(a=>a.splitCategory==='valuable_liability')
||assets.find(a=>/home|house/i.test(a.label||''))||null;
}
function HomeEquityBreakdown({loanCfg,portions,liveBalance,assets,liabilities,onAddPrice}){
const house=findHouseAsset(assets,liabilities,loanCfg);
const purchase=cfgNum(loanCfg.purchasePrice,null);
const originalLoan=portions.reduce((s,p)=>s+(Number(p.principal)||0),0);
const box={background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:'12px 14px',marginTop:16};
const h={fontSize:12,fontWeight:700,color:C.t2,marginBottom:8};
if(!house)return(<div style={box}><div style={h}>Home equity</div><div style={{fontSize:11,color:C.t4}}>Add your home as an asset on the Net Worth tab to see your equity.</div></div>);
if(purchase==null)return(<div style={box}><div style={h}>Home equity</div><button onClick={onAddPrice} style={{background:'none',border:'none',padding:0,color:C.cyan,fontSize:12,cursor:'pointer',fontFamily:F.sans,textDecoration:'underline'}}>Add your purchase price to see the breakdown</button></div>);
const houseValue=Number(house.value)||0;
const otherBorrowing=portions.filter(p=>p.notForPurchase).reduce((s,p)=>s+(Number(p.principal)||0),0);
const purchaseLoan=originalLoan-otherBorrowing;
const deposit=purchase-purchaseLoan,repaid=originalLoan-liveBalance,valueChange=houseValue-purchase;
const total=deposit-otherBorrowing+repaid+valueChange;
// The figure Net Worth uses: the home minus the liabilities secured on it (or linked to the loan accounts).
const loanAccts=new Set(portions.map(p=>p.akahuAccountId).filter(Boolean));
let nwLoans=liabilities.filter(l=>l.offsetsAssetId&&String(l.offsetsAssetId)===String(house.id));
if(!nwLoans.length)nwLoans=liabilities.filter(l=>l.akahuAccountId&&loanAccts.has(l.akahuAccountId));
const nwEquity=nwLoans.length?houseValue-nwLoans.reduce((s,l)=>s+num(l.value),0):null;
const mismatch=nwEquity!=null&&Math.abs(nwEquity-total)>=1;
const rows=[{l:'Deposit',v:deposit,n:`${fmtS(purchase)} price − ${fmtS(purchaseLoan)} borrowed`},...(otherBorrowing>0?[{l:'Other borrowing',v:-otherBorrowing,n:portions.filter(p=>p.notForPurchase).map(p=>p.label).join(', ')}]:[]),{l:'Principal repaid',v:repaid,n:`${fmtS(originalLoan)} − ${fmtS(liveBalance)} owing`},{l:'Value change',v:valueChange,n:`${house.label} ${fmtS(houseValue)} − ${fmtS(purchase)} paid`}];
return(
<div style={box} data-testid="home-equity-breakdown">
<div style={h}>Home equity</div>
{rows.map(r=>(<div key={r.l} style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',padding:'4px 0'}}><div><div style={{fontSize:12,color:C.t2}}>{r.l}</div><div style={{fontSize:10,color:C.t5}}>{r.n}</div></div><Mono color={r.v<0?C.red:C.t1} size={13}>{r.v<0?'−':'+'}{fmtS(Math.abs(r.v))}</Mono></div>))}
<div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',padding:'8px 0 2px',borderTop:`1px solid ${C.border}`,marginTop:4}}><div style={{fontSize:13,fontWeight:700,color:C.t1}}>Total equity</div><Mono color={total>=0?C.green:C.red} size={15}>{total<0?'−':''}{fmtS(Math.abs(total))}</Mono></div>
<div style={{display:'flex',gap:14,fontSize:11,color:C.t3,marginTop:4}}><span>Equity {houseValue>0?fmtN(Math.round(total/houseValue*1000)/10):'—'}% of value</span><span>LVR {houseValue>0?fmtN(Math.round(liveBalance/houseValue*1000)/10):'—'}%</span></div>
{mismatch&&<div style={{fontSize:10,color:C.amber,marginTop:6}}>Net Worth shows {fmtS(nwEquity)} equity on this home: its linked loan balances differ from these portions by {fmtS(Math.abs(nwEquity-total))}.</div>}
</div>
);
}
function MortgageWidget({loanCfg,setLoanCfg,portions,setPortions,displayPeriod="monthly",akahuBalances=[],syncedTransactions=[],freedomPlan=null,assets=[],liabilities=[]}){
const[loanCfgD,setLoanCfgD]=useState(loanCfg);
useEffect(()=>{setLoanCfgD(loanCfg);},[loanCfg]);
const[showSetup,setShowSetup]=useState(false);
const[chartView,setChartView]=useState("balance");
const[hoverIdx,setHoverIdx]=useState(null);
const[showAddPortion,setShowAddPortion]=useState(false);
const[newPortion,setNewPortion]=useState({label:'',principal:'',annualRate:'',fixedUntil:''});
const[expandedPortionId,setExpandedPortionId]=useState(null);
const[rateFormReq,setRateFormReq]=useState(null);
function updatePortion(id,updater){setPortions(prev=>prev.map(p=>p.id===id?updater(p):p));}
const freq=payFreq(loanCfg.paymentFrequency);const freqInfo=PAY_FREQS[freq];
const portionStates=useMemo(()=>portions.map(p=>({id:p.id,state:portionTodayState(p,loanCfg,syncedTransactions,akahuBalances)})),[portions,loanCfg,syncedTransactions,akahuBalances]);
// Carded rates for the refix planner (shared across portions).
const[carded,setCarded]=useState(()=>loadLS('ft_cardedRates',{rates:{},enteredAt:null}));
useEffect(()=>{saveLS('ft_cardedRates',JSON.stringify(carded));},[carded]);
const setCardedRate=(k,v)=>setCarded(c=>({rates:{...c.rates,[k]:v},enteredAt:new Date().toISOString()}));
// Split a portion into several at a refix: each copy keeps the history scaled to its share.
function splitPortion(id,parts){
setPortions(prev=>prev.flatMap(p=>{
if(p.id!==id)return[p];
const base=Date.now();const offsetIdx=Math.max(0,parts.findIndex(x=>x.floating));
const scale=(v,f)=>v==null||String(v).trim()===''?v:String(Math.round((Number(v)||0)*f*100)/100);
return parts.map((pt,i)=>{const{refixPlan,...rest}=p;return{...rest,id:base+i,label:`${p.label} · ${pt.label}`,
principal:scale(p.principal,pt.fraction),shareOfAccount:(p.shareOfAccount!=null?Number(p.shareOfAccount):1)*pt.fraction,
repaymentOverride:scale(p.repaymentOverride,pt.fraction),
lumpSums:(p.lumpSums||[]).map(l=>({...l,amount:scale(l.amount,pt.fraction)})),
rateChanges:[...(p.rateChanges||[]),{id:base+100+i,date:pt.date,rate:String(pt.rate)}],fixedUntil:pt.fixedUntil,
...(i===offsetIdx?{}:{offsetAccountIds:[],offsetManual:'',offsetMonthlyChange:'',offsetLiveBalance:undefined})};});
}));
}
// What each portion's offset saves vs no offset.
const offsetSavings=useMemo(()=>{const out={};portionStates.forEach(({id,state})=>{if(!(state.offsetBalance>0)&&!(state.offsetMonthly>0))return;const w=buildForwardSchedule(state),wo=buildForwardSchedule(state,0,0,null,{noOffset:true});const sum=sc=>sc.reduce((a,e)=>a+e.interest,0);const end=sc=>sc.length?sc[sc.length-1].date:null;const a=end(w),b=end(wo);out[id]={interest:sum(wo)-sum(w),months:a&&b?Math.round(((b.getFullYear()-a.getFullYear())*12+(b.getMonth()-a.getMonth()))):0};});return out;},[portionStates]);
const portionSchedules=useMemo(()=>portionStates.map(({id,state})=>({id,schedule:buildForwardSchedule(state),startBalance:state.balance,repayment:state.repayment})),[portionStates]);
const combinedBalanceToday=useMemo(()=>portionSchedules.reduce((s,ps)=>s+ps.startBalance,0),[portionSchedules]);
const totalPrincipal=portions.reduce((s,p)=>s+(Number(p.principal)||0),0);
const{totalInterest:combinedTotalInterest,paidOffDate:paidOff,repayment:combinedRepayment,yearsLeft}=useMemo(()=>aggregateSchedules(portionSchedules),[portionSchedules]);
// Interest paid so far = repayments since the loans started − principal repaid.
const interestPaid=useMemo(()=>{
const history=loanRepaymentHistory(portions,loanCfg,syncedTransactions,akahuBalances);
const paid=history.reduce((s,r)=>s+r.amount,0),repaid=portions.reduce((s,p)=>{const st=portionStates.find(x=>x.id===p.id)?.state;return s+(st?(Number(p.principal)||0)-st.balance:0);},0);
return{amount:Math.max(0,paid-repaid),est:history.some(r=>r.est)};
},[portions,portionStates,syncedTransactions,loanCfg,akahuBalances]);
const interestPaidLabel=`${fmt(interestPaid.amount)} interest paid so far${interestPaid.est?" (est.)":""}`;
const combinedLifeInterest=interestPaid.amount+combinedTotalInterest;
const combinedTotalCost=totalPrincipal+combinedLifeInterest;
const pDays=PERIODS.find(p=>p.key===displayPeriod).days;
const periodPmt=repaymentPerPeriod(combinedRepayment,freq,displayPeriod);
const pmtLabel=({weekly:"Weekly",fortnightly:"Fortnightly",monthly:"Monthly",yearly:"Yearly"})[displayPeriod]+" Payment";
const pmtSub=displayPeriod===freq?undefined:`${fmt(combinedRepayment)} ${freqInfo.adj.toLowerCase()}`;
const[whatIf,setWhatIf]=useState({active:false,portionId:null,extraPerPayment:0,lumpAtStart:0});
const whatIfPortionSchedule=useMemo(()=>{
if(!whatIf.active||!whatIf.portionId)return[];
const entry=portionStates.find(x=>x.id===whatIf.portionId);
if(!entry)return[];
return buildForwardSchedule(entry.state,whatIf.extraPerPayment,whatIf.lumpAtStart);
},[whatIf,portionStates]);
const scActive=whatIf.active&&whatIf.portionId&&whatIfPortionSchedule.length>0;
const scPortionSchedules=useMemo(()=>portionSchedules.map(ps=>scActive&&ps.id===whatIf.portionId?{...ps,schedule:whatIfPortionSchedule,startBalance:Math.max(0,ps.startBalance),repayment:ps.repayment+(Number(whatIf.extraPerPayment)||0)}:ps),[portionSchedules,scActive,whatIf.portionId,whatIf.extraPerPayment,whatIfPortionSchedule]);
const{totalInterest:scCombinedTotalInterest,paidOffDate:scPaidOff,repayment:scCombinedRepayment,yearsLeft:scYearsLeft}=useMemo(()=>scActive?aggregateSchedules(scPortionSchedules):{totalInterest:0,paidOffDate:null,repayment:0,yearsLeft:0},[scActive,scPortionSchedules]);
const scPeriodPmt=repaymentPerPeriod(scCombinedRepayment,freq,displayPeriod);
const scCombinedLifeInterest=interestPaid.amount+scCombinedTotalInterest;
const scCombinedTotalCost=totalPrincipal+scCombinedLifeInterest;
// Stress test: rates +1% at each portion's next refix.
const[stressOn,setStressOn]=useState(false);
const stressSchedules=useMemo(()=>{
if(!stressOn)return null;
return portionStates.map(({id,state})=>{const p=portions.find(x=>x.id===id);const sched=buildForwardSchedule(state,0,0,stressRateChanges(state,p&&p.fixedUntil));return{id,schedule:sched,startBalance:state.balance,repayment:state.repayment};});
},[stressOn,portionStates,portions]);
const stressAgg=useMemo(()=>stressSchedules?aggregateSchedules(stressSchedules):null,[stressSchedules]);
const stressRepaymentChange=useMemo(()=>{
if(!stressSchedules)return 0;
// Change in the per-payment repayment once every portion has refixed.
return stressSchedules.reduce((s,ps)=>{const refix=ps.schedule.find(e=>Math.abs(e.repayment-ps.repayment)>0.005);return s+(refix?refix.repayment-ps.repayment:0);},0);
},[stressSchedules]);
const[showRefi,setShowRefi]=useState(false);
const[refi,setRefi]=useState({scope:'all',rate:'',termYears:'',costs:''});
const refiComparison=useMemo(()=>{
if(!showRefi)return null;
const nr=Number(refi.rate),nt=Number(refi.termYears),nc=Number(refi.costs)||0;
if(!nr||!nt)return null;
let curBal=0,curPay=0,curTotalInterest=0;
const scopedPortions=refi.scope==='all'?portions:portions.filter(p=>p.id===refi.scope);
scopedPortions.forEach(p=>{
const ps=portionSchedules.find(x=>x.id===p.id);if(!ps||!ps.startBalance)return;
curBal+=ps.startBalance;curPay+=ps.repayment;curTotalInterest+=ps.schedule.reduce((s2,e)=>s2+e.interest,0);
});
if(!curBal)return null;
const nBal=curBal+nc,nN=Math.round(nt*freqInfo.ppy);
const nPay=annuityPayment(nBal,nr,freq,nN);
const nTotalInterest=nPay*nN-nBal;
const saving=curPay-nPay;
return{currentBalance:curBal,currentPayment:curPay,refiPayment:nPay,saving,interestSaved:curTotalInterest-nTotalInterest,breakEvenMonths:saving>0?nc/saving*12/freqInfo.ppy:null};
},[showRefi,refi,portions,portionSchedules,freq,freqInfo]);
const W=400,H=260,LPAD=52,RPAD=8,PAD=LPAD;
const todayDate=useMemo(()=>parseDt(todayStr),[]);
const loanStartDate=useMemo(()=>parseDt(loanCfg.startDate),[loanCfg.startDate]);
const addMonths=(d,n)=>{const x=new Date(d);x.setMonth(x.getMonth()+n);return x;};
// Interest vs Principal: sum per-payment entries in 12-month blocks starting today.
const sumBlocks=(psList,numYears)=>Array.from({length:numYears},(_,yi)=>{
const start=addMonths(todayDate,yi*12),endEx=addMonths(todayDate,(yi+1)*12);
let balance=0,interest=0,principal=0,lump=0;
psList.forEach(ps=>{
ps.schedule.forEach(e=>{if(e.date>=start&&e.date<endEx){interest+=e.interest;principal+=e.principal;lump+=e.lump;}});
balance+=balanceAtDate(ps.schedule,ps.startBalance,new Date(endEx.getTime()-1));
});
const end=addMonths(start,11);
return{year:start.getFullYear(),balance,interest,principal,lump,start,end};
});
const numYears=paidOff?Math.max(1,Math.ceil(((paidOff.getFullYear()-todayDate.getFullYear())*12+(paidOff.getMonth()-todayDate.getMonth())+1)/12)):0;
const combinedData=useMemo(()=>sumBlocks(portionSchedules,numYears),[portionSchedules,numYears,todayDate]);
const scCombinedData=useMemo(()=>scActive?sumBlocks(scPortionSchedules,numYears):null,[scActive,scPortionSchedules,numYears,todayDate]);
const maxStack=Math.max(...combinedData.map(d=>d.interest+d.principal+d.lump),1);
// Balance timeline: loan start → month-ends (scheduled) → today (live) → month-ends (projected) → payoff.
const futureMonthEnds=(psList)=>{
const last=psList.reduce((m,ps)=>{const l=ps.schedule[ps.schedule.length-1];return l&&(!m||l.date>m)?l.date:m;},null);
const pts=[];if(!last)return pts;
for(let i=0;i<12*MORTGAGE_CAP_YEARS+2;i++){
const me=monthEnd(todayDate.getFullYear(),todayDate.getMonth()+i);if(me<=todayDate)continue;
const d=me>last?last:me;
pts.push({date:d,balance:psList.reduce((s,ps)=>s+balanceAtDate(ps.schedule,ps.startBalance,d),0),isPast:false,fi:pts.length+1});
if(me>=last)break;
}
return pts;
};
const timeline=useMemo(()=>{
const pts=[];
if(loanStartDate<todayDate){
pts.push({date:loanStartDate,balance:totalPrincipal,isPast:true});
for(let i=0;i<12*MORTGAGE_CAP_YEARS;i++){
const me=monthEnd(loanStartDate.getFullYear(),loanStartDate.getMonth()+i);if(me>=todayDate)break;if(me<=loanStartDate)continue;
pts.push({date:me,balance:portionStates.reduce((s,{id,state})=>s+balanceAtDate(state.pastSchedule,Number(portions.find(x=>x.id===id)?.principal)||0,me),0),isPast:true});
}
}
pts.push({date:todayDate,balance:combinedBalanceToday,isPast:false,isToday:true,fi:0});
return pts.concat(futureMonthEnds(portionSchedules));
},[portions,portionStates,portionSchedules,loanStartDate,todayDate,combinedBalanceToday,totalPrincipal]);
const todayIdx=timeline.findIndex(d=>d.isToday);
const scTimeline=useMemo(()=>scActive?[{date:todayDate,balance:combinedBalanceToday,fi:0}].concat(futureMonthEnds(scPortionSchedules)):null,[scActive,scPortionSchedules,todayDate,combinedBalanceToday]);
const stressTimeline=useMemo(()=>stressSchedules?[{date:todayDate,balance:combinedBalanceToday,fi:0}].concat(futureMonthEnds(stressSchedules)):null,[stressSchedules,todayDate,combinedBalanceToday]);
// One date-based x scale for line, markers, hover and labels.
const tMin=timeline.length?timeline[0].date.getTime():todayDate.getTime();
const tMax=Math.max(timeline.length?timeline[timeline.length-1].date.getTime():0,scTimeline&&scTimeline.length?scTimeline[scTimeline.length-1].date.getTime():0,stressTimeline&&stressTimeline.length?stressTimeline[stressTimeline.length-1].date.getTime():0,tMin+86400000);
const xScale=d=>LPAD+(new Date(d).getTime()-tMin)/(tMax-tMin)*(W-LPAD-RPAD);
const maxV=Math.max(totalPrincipal,...timeline.map(d=>d.balance),1);
const yScale=v=>H-LPAD-Math.max(0,v)/maxV*(H-LPAD-RPAD*4);
const toPath=pts=>pts.map((d,i)=>`${i===0?"M":"L"}${xScale(d.date).toFixed(2)},${yScale(d.balance).toFixed(2)}`).join(" ");
const pastPath=todayIdx>0?toPath(timeline.slice(0,todayIdx+1)):null;
const futurePath=todayIdx>=0?toPath(timeline.slice(todayIdx)):null;
const balPath=toPath(timeline);
const scenPath=scTimeline?toPath(scTimeline):null;
const stressPath=stressTimeline?toPath(stressTimeline):null;
const balanceAt=date=>{
const t=new Date(date).getTime();
if(!timeline.length)return 0;
if(t<=timeline[0].date.getTime())return timeline[0].balance;
for(let i=1;i<timeline.length;i++){const a=timeline[i-1],b=timeline[i];const ta=a.date.getTime(),tb=b.date.getTime();if(t<=tb)return a.balance+(b.balance-a.balance)*(t-ta)/(tb-ta);}
return timeline[timeline.length-1].balance;
};
const yearTicks=useMemo(()=>{
if(!timeline.length)return[];
const ticks=[];
for(let k=0;;k+=5){const d=new Date(loanStartDate);d.setFullYear(d.getFullYear()+k);if(d.getTime()>tMax)break;if(d.getTime()>=tMin)ticks.push(d);}
return ticks;
},[timeline,loanStartDate,tMin,tMax]);
const barW=Math.max(1,(W-LPAD-RPAD)/combinedData.length-1);
const barX=i=>LPAD+i*(barW+1);
const curYearBarIdx=Math.max(0,combinedData.findIndex(d=>d.year===todayDate.getFullYear()));
const[reduceMotion,setReduceMotion]=useState(()=>typeof window!=="undefined"&&!!window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
useEffect(()=>{
if(typeof window==="undefined"||!window.matchMedia)return;
const mq=window.matchMedia("(prefers-reduced-motion: reduce)");
const h=e=>setReduceMotion(e.matches);
if(mq.addEventListener){mq.addEventListener("change",h);return()=>mq.removeEventListener("change",h);}
mq.addListener(h);return()=>mq.removeListener(h);
},[]);
useEffect(()=>{setHoverIdx(null);},[chartView]);
const todayPt=todayIdx>=0?{x:xScale(todayDate),y:yScale(combinedBalanceToday)}:null;
const todayLabel=`Today · ${fmtS(combinedBalanceToday)}`;
const todayLabelPos=(()=>{
if(!todayPt)return null;
const tw=todayLabel.length*5.4;// approx width at fontSize 9
if(todayPt.y-12>=10){
// above the dot
if(todayPt.x-tw/2<LPAD)return{x:Math.max(todayPt.x-4,LPAD),y:todayPt.y-10,anchor:"start"};
if(todayPt.x+tw/2>W-RPAD)return{x:Math.min(todayPt.x+4,W-RPAD),y:todayPt.y-10,anchor:"end"};
return{x:todayPt.x,y:todayPt.y-10,anchor:"middle"};
}
// too close to the top: left of the dot, or right if no room on the left
if(todayPt.x-8-tw>=0)return{x:todayPt.x-8,y:todayPt.y+3,anchor:"end"};
return{x:todayPt.x+8,y:todayPt.y+12,anchor:"start"};
})();
const nearestIdx=t=>{let best=0,bd=Infinity;timeline.forEach((d,i)=>{const dd=Math.abs(d.date.getTime()-t);if(dd<bd){bd=dd;best=i;}});return best;};
const hoverPt=chartView==="balance"&&hoverIdx!==null?timeline[hoverIdx]:null;
const hoverBar=chartView==="split"&&hoverIdx!==null?combinedData[hoverIdx]:null;

return(
<div style={{background:C.card,borderRadius:16,overflow:"hidden",marginBottom:16}}>
<div style={{background:"linear-gradient(135deg,#0f172a,#111827)",borderBottom:`1px solid ${C.border}`,padding:"16px 20px"}}>
<Row mb={12}>
<div>
<Label color={C.t3} mb={2}>Mortgage Tracker</Label>
<Mono color={C.t1} size={22}>{fmt(combinedBalanceToday)}</Mono>
<div style={{fontSize:11,color:C.t3,marginTop:2}}>Original loan: <span style={{color:C.t2,fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em"}}>{fmt(totalPrincipal)}</span></div>
<div style={{fontSize:12,color:C.t3,marginTop:2}}>{loanCfg.termYears} yr · {freqInfo.adj.toLowerCase()} · from {loanCfg.startDate}</div>
</div>
<Btn onClick={()=>{setLoanCfgD(loanCfg);setShowSetup(s=>!s);}} bg={showSetup?"rgba(110,231,183,.15)":C.border} border={showSetup?C.green:C.t5} color={showSetup?C.green:C.t2}><span style={{display:'flex',alignItems:'center',gap:5}}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>Setup</span></Btn>
</Row>
<div className="hscroll" style={{gap:10}}>
{(scActive?[
{label:pmtLabel,val:fmt(scPeriodPmt),color:C.purple,diff:`+${fmt(scPeriodPmt-periodPmt)} extra/${PWORD[displayPeriod]||displayPeriod}`},
{label:"Interest remaining",val:fmt(scCombinedTotalInterest),color:C.purple,diff:`save ${fmt(combinedTotalInterest-scCombinedTotalInterest)}`},
{label:"Total Cost",val:fmt(scCombinedTotalCost),color:C.purple,diff:`save ${fmt(combinedTotalCost-scCombinedTotalCost)}`,sub:interestPaidLabel},
{label:"Paid Off",val:scPaidOff?`${MON_SHORT[scPaidOff.getMonth()]} ${scPaidOff.getFullYear()}`:"—",color:C.purple,diff:`${(yearsLeft-scYearsLeft).toFixed(1)} yrs earlier`},
{label:"Years Left",val:`${scYearsLeft.toFixed(1)} yrs`,color:C.purple,diff:`save ${(yearsLeft-scYearsLeft).toFixed(1)} yrs`},
]:[
{label:pmtLabel,val:fmt(periodPmt),color:C.t1,sub:pmtSub},
{label:"Interest remaining",val:fmt(combinedTotalInterest),color:C.red},
{label:"Total Cost",val:fmt(combinedTotalCost),color:C.amber,sub:interestPaidLabel},
{label:"Paid Off",val:paidOff?`${MON_SHORT[paidOff.getMonth()]} ${paidOff.getFullYear()}`:"—",color:C.green},
{label:"Years Left",val:`${yearsLeft.toFixed(1)} yrs`,color:C.cyan},
]).map(s=>(
<div key={s.label} style={{background:scActive?"rgba(167,139,250,.07)":"rgba(255,255,255,.03)",border:`1px solid ${scActive?"rgba(167,139,250,.3)":C.border}`,borderRadius:10,padding:"10px 14px",minWidth:130,flexShrink:0}}>
<div style={{fontSize:10,color:C.t4,marginBottom:4,textTransform:"uppercase",letterSpacing:".06em"}}>{s.label}</div>
<Mono color={s.color} size={14}>{s.val}</Mono>
{s.diff&&<div style={{fontSize:10,color:C.purple,marginTop:3}}>{s.diff}</div>}
{s.sub&&<div style={{fontSize:10,color:C.t4,marginTop:3}}>{s.sub}</div>}
</div>
))}
</div>
</div>
{showSetup&&(
<div style={{background:C.bg,borderBottom:`1px solid ${C.border}`,padding:"16px 20px"}}>
<div style={{fontSize:13,fontWeight:700,color:C.t2,marginBottom:14}}>Loan Settings</div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:12}}>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:5}}>Start Date</label><input className="fi" type="date" value={loanCfgD.startDate} onChange={e=>setLoanCfgD(d=>({...d,startDate:e.target.value}))} style={{padding:"9px 12px"}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:5}}>Term (years)</label><input className="fi" type="text" inputMode="decimal" value={loanCfgD.termYears} onFocus={e=>e.target.select()} onChange={e=>setLoanCfgD(d=>({...d,termYears:typed(e)}))} style={{padding:"9px 12px"}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:5}}>Repayments</label><select className="fi" value={payFreq(loanCfgD.paymentFrequency)} onChange={e=>setLoanCfgD(d=>({...d,paymentFrequency:e.target.value}))} style={{padding:"9px 12px"}}><option value="weekly">Weekly</option><option value="fortnightly">Fortnightly</option><option value="monthly">Monthly</option></select></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:5}}>At each refix</label><select className="fi" value={loanCfgD.atRefix==="keepRepayment"?"keepRepayment":"keepEndDate"} onChange={e=>setLoanCfgD(d=>({...d,atRefix:e.target.value}))} style={{padding:"9px 12px"}}><option value="keepEndDate">Keep end date</option><option value="keepRepayment">Keep repayment</option></select></div>
</div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:12}}>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:5}}>Purchase price ($)</label><input id="loan-purchase-price" className="fi" type="text" inputMode="decimal" placeholder="e.g. 720000" value={loanCfgD.purchasePrice??''} onFocus={e=>e.target.select()} onChange={e=>setLoanCfgD(d=>({...d,purchasePrice:typed(e)}))} style={{padding:"9px 12px"}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:5}}>Home (Net Worth asset)</label><select className="fi" value={loanCfgD.houseAssetId??''} onChange={e=>setLoanCfgD(d=>({...d,houseAssetId:e.target.value}))} style={{padding:"9px 12px"}}><option value="">Auto</option>{assets.map(a=><option key={a.id} value={String(a.id)}>{a.label}</option>)}</select></div>
</div>
<div style={{fontSize:10,color:C.t4,marginBottom:12,lineHeight:1.5}}>Keep end date: the bank recalculates your repayment at each rate change so the loan still finishes by its original end date. Keep repayment: the repayment stays the same and the term moves.</div>
<GradBtn onClick={()=>{setLoanCfg({...loanCfgD,termYears:Number(loanCfgD.termYears)||0});setShowSetup(false);}}>Apply Changes</GradBtn>
</div>
)}
{portions.map(p=>{const alert=portionRateAlert(p);if(!alert)return null;return(
<div key={p.id} style={{background:`rgba(${alert.color==="#fb7185"?"251,113,133":"251,191,36"},.1)`,borderBottom:`1px solid rgba(${alert.color==="#fb7185"?"251,113,133":"251,191,36"},.25)`,padding:"10px 20px",display:"flex",alignItems:"center",gap:10}}>
<span style={{fontSize:16}}>{alert.icon}</span>
<div><div style={{fontSize:12,fontWeight:700,color:alert.color}}>{alert.title}</div><div style={{fontSize:11,color:C.t2}}>{alert.msg}</div></div>
</div>
);})}
<div style={{padding:"16px 20px"}}>
<div style={{display:"flex",gap:8,marginBottom:14,alignItems:"center",flexWrap:"wrap"}}>
{[{k:"balance",l:"Balance"},{k:"split",l:"Interest vs Principal"}].map(o=>(
<button key={o.k} onClick={()=>setChartView(o.k)} className={`rb ${chartView===o.k?"on":""}`}>{o.l}</button>
))}
<button onClick={()=>setWhatIf(w=>({...w,active:!w.active,portionId:w.portionId||portions[0]?.id||null}))} className={`rb ${whatIf.active?"on":""}`} style={{marginLeft:"auto",color:whatIf.active?C.purple:undefined,borderColor:whatIf.active?C.purple:undefined,background:whatIf.active?"rgba(167,139,250,.15)":undefined}}>{whatIf.active?"✓ ":""}What-if</button>
<button onClick={()=>setShowRefi(v=>!v)} className={`rb ${showRefi?"oo":""}`}>{showRefi?"✓ ":""}Refinance</button>
<button onClick={()=>setStressOn(v=>!v)} className="rb" style={stressOn?{color:C.red,borderColor:C.red,background:"rgba(251,113,133,.12)"}:{}}>{stressOn?"✓ ":""}Rates +1% at next refix</button>
</div>
{stressOn&&stressAgg&&(
<div style={{background:"rgba(251,113,133,.06)",border:`1px solid rgba(251,113,133,.3)`,borderRadius:12,padding:14,marginBottom:14}}>
<div style={{fontSize:12,fontWeight:700,color:C.red,marginBottom:10}}>Stress test: rates +1% at next refix</div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
{[{label:"Extra interest",val:`+${fmt(Math.max(0,stressAgg.totalInterest-combinedTotalInterest))}`,color:C.red},
{label:`Repayment change`,val:Math.abs(stressRepaymentChange)<0.005?"No change":`+${fmt(stressRepaymentChange)}/${freqInfo.noun}`,color:Math.abs(stressRepaymentChange)<0.005?C.t2:C.red},
{label:"Paid off",val:stressAgg.paidOffDate?`${MON_SHORT[stressAgg.paidOffDate.getMonth()]} ${stressAgg.paidOffDate.getFullYear()}`:"—",color:C.t2},
{label:"Years left",val:`${stressAgg.yearsLeft.toFixed(1)} yrs`,color:C.t2}].map(x=>(
<div key={x.label} style={{background:C.bg,borderRadius:8,padding:"8px 10px"}}><div style={{fontSize:10,color:C.t3,marginBottom:3}}>{x.label}</div><Mono color={x.color} size={13}>{x.val}</Mono></div>
))}
</div>
<div style={{fontSize:10,color:C.t4,marginTop:8,lineHeight:1.5}}>Each portion's rate goes up 1% from its next entered rate change, else its fixed-until date, else its next payment. {loanCfg.atRefix==="keepRepayment"?"Keep repayment: the term stretches instead.":"Keep end date: repayments rise to finish on time."}</div>
</div>
)}
{whatIf.active&&(
<div style={{background:"rgba(167,139,250,.07)",border:`1px solid rgba(167,139,250,.2)`,borderRadius:12,padding:14,marginBottom:14}}>
<div style={{fontSize:12,fontWeight:700,color:C.purple,marginBottom:10}}>What-if Scenario</div>
<div style={{marginBottom:10}}>
<label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Portion</label>
<select className="fi" value={whatIf.portionId||''} onChange={e=>setWhatIf(w=>({...w,portionId:e.target.value?Number(e.target.value):null}))} style={{padding:"8px 12px"}}>
{portions.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
</select>
</div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Extra per payment ($)</label><input className="fi" type="text" inputMode="decimal" value={whatIf.extraPerPayment===0?"":whatIf.extraPerPayment} onFocus={e=>e.target.select()} onChange={e=>setWhatIf(w=>({...w,extraPerPayment:typed(e)}))} style={{padding:"8px 12px"}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Lump sum now ($)</label><input className="fi" type="text" inputMode="decimal" value={whatIf.lumpAtStart===0?"":whatIf.lumpAtStart} onFocus={e=>e.target.select()} onChange={e=>setWhatIf(w=>({...w,lumpAtStart:typed(e)}))} style={{padding:"8px 12px"}}/></div>
</div>
<div style={{fontSize:10,color:C.t5,marginTop:8,fontStyle:'italic'}}>Extra payments apply to this portion only — pick whichever one you'd actually direct the money to.</div>
</div>
)}
{showRefi&&(
<div style={{background:"rgba(251,191,36,.06)",border:`1px solid rgba(251,191,36,.3)`,borderRadius:12,padding:14,marginBottom:14}}>
<div style={{fontSize:12,fontWeight:700,color:C.amber,marginBottom:12}}>Refinance Comparison</div>
<div style={{marginBottom:10}}>
<label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Refinance</label>
<select className="fi" value={refi.scope} onChange={e=>setRefi(r=>({...r,scope:e.target.value==='all'?'all':Number(e.target.value)}))} style={{padding:"8px 12px"}}>
<option value="all">Whole mortgage (all portions)</option>
{portions.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
</select>
</div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:12}}>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>New Rate (%)</label><input className="fi" type="text" inputMode="decimal" value={refi.rate} onFocus={e=>e.target.select()} onChange={e=>setRefi(r=>({...r,rate:typed(e)}))} style={{padding:"8px 10px"}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>New Term (yrs)</label><input className="fi" type="text" inputMode="decimal" value={refi.termYears} onFocus={e=>e.target.select()} onChange={e=>setRefi(r=>({...r,termYears:typed(e)}))} style={{padding:"8px 10px"}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Refi Costs ($)</label><input className="fi" type="text" inputMode="decimal" placeholder="0" value={refi.costs} onFocus={e=>e.target.select()} onChange={e=>setRefi(r=>({...r,costs:typed(e)}))} style={{padding:"8px 10px"}}/></div>
</div>
{refiComparison&&<>
<div style={{fontSize:11,color:C.t3,marginBottom:8}}>Current balance being refinanced: <Mono color={C.t2} size={11}>{fmt(refiComparison.currentBalance)}</Mono></div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
{[{label:`Current ${freqInfo.adj.toLowerCase()}`,val:fmt(refiComparison.currentPayment),color:C.t2},{label:`New ${freqInfo.adj.toLowerCase()}`,val:fmt(refiComparison.refiPayment),color:refiComparison.refiPayment<refiComparison.currentPayment?C.green:C.red},{label:`Saving per ${freqInfo.noun}`,val:(refiComparison.saving>=0?"+":"−")+fmt(Math.abs(refiComparison.saving)),color:refiComparison.saving>=0?C.green:C.red},{label:"Interest saved",val:(refiComparison.interestSaved>=0?"+":"-")+fmtS(Math.abs(refiComparison.interestSaved)),color:refiComparison.interestSaved>=0?C.green:C.red}].map(s=>(
<div key={s.label} style={{background:C.bg,borderRadius:8,padding:"8px 10px"}}><div style={{fontSize:10,color:C.t3,marginBottom:3}}>{s.label}</div><Mono color={s.color} size={13}>{s.val}</Mono></div>
))}
</div>
{refiComparison.breakEvenMonths!=null&&<div style={{fontSize:12,color:C.t2}}>💡 Break-even in <strong>{Math.ceil(refiComparison.breakEvenMonths)} months</strong></div>}
</>}
</div>
)}
<div style={{margin:"0 -20px",marginBottom:6}} onMouseLeave={()=>setHoverIdx(null)}>
<svg width="100%" height="260" viewBox={`0 0 ${W} ${H}`} style={{display:"block",cursor:"crosshair"}}
onMouseMove={e=>{const rect=e.currentTarget.getBoundingClientRect();const vbH=H;const sc=Math.min(rect.width/W,rect.height/vbH);const mx=(e.clientX-rect.left-(rect.width-W*sc)/2)/sc;
if(chartView==="balance"){if(!timeline.length)return;const t=tMin+(mx-LPAD)/(W-LPAD-RPAD)*(tMax-tMin);setHoverIdx(nearestIdx(t));}
else{if(!combinedData.length)return;const idx=Math.floor((mx-LPAD)/(barW+1));setHoverIdx(Math.max(0,Math.min(combinedData.length-1,idx)));}}}>
{chartView==="balance"&&<>
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.green} stopOpacity=".18"/><stop offset="100%" stopColor={C.green} stopOpacity=".01"/></linearGradient></defs>
{timeline.length>1&&<path d={`${balPath} L${xScale(timeline[timeline.length-1].date)},${H-LPAD} L${xScale(timeline[0].date)},${H-LPAD} Z`} fill="url(#bg)"/>}
{pastPath&&<path d={pastPath} fill="none" stroke={C.green} strokeWidth={2} strokeOpacity={.5} strokeLinejoin="round"/>}
{futurePath&&<path d={futurePath} fill="none" stroke={C.green} strokeWidth={2} strokeLinejoin="round"/>}
{scenPath&&<path d={scenPath} fill="none" stroke={C.purple} strokeWidth={2} strokeDasharray="5 3"/>}
{stressPath&&<path d={stressPath} fill="none" stroke={C.red} strokeWidth={1.75} strokeDasharray="4 3" opacity={.9}/>}
{[...new Set(portionStates.flatMap(({state})=>state.rateChanges.map(rc=>rc.date.getTime())))].map(t=>{if(t<tMin||t>tMax)return null;const x=xScale(t);return <line key={`rc${t}`} x1={x} y1={RPAD*2} x2={x} y2={H-LPAD} stroke={C.amber} strokeWidth={1} strokeDasharray="3 2" opacity={.7}/>;})}
{portionStates.flatMap(({state})=>state.lumpSums).map((l,i)=>{const t=l.date.getTime();if(t<tMin||t>tMax)return null;return <circle key={`ls${i}`} cx={xScale(l.date)} cy={yScale(balanceAt(l.date))} r={4} fill={C.purple} stroke={C.bg} strokeWidth={1.5}/>;})}
{[0,.25,.5,.75,1].map(f=><text key={f} x={LPAD-4} y={yScale(totalPrincipal*f)+4} fill={C.t5} fontSize={9} textAnchor="end">{fmtS(totalPrincipal*f)}</text>)}
{todayPt&&<g pointerEvents="none">
<line x1={todayPt.x} y1={todayPt.y} x2={todayPt.x} y2={H-LPAD} stroke={C.green} strokeWidth={1} strokeDasharray="2 3" opacity={.6}/>
{!reduceMotion&&<circle cx={todayPt.x} cy={todayPt.y} r={4} fill="none" stroke={C.green} strokeWidth={1.5} opacity={.6}>
<animate attributeName="r" from="4" to="12" dur="1.8s" repeatCount="indefinite"/>
<animate attributeName="opacity" from=".6" to="0" dur="1.8s" repeatCount="indefinite"/>
</circle>}
<circle cx={todayPt.x} cy={todayPt.y} r={4} fill={C.green} stroke={C.bg} strokeWidth={2}/>
{todayLabelPos&&<text x={todayLabelPos.x} y={todayLabelPos.y} textAnchor={todayLabelPos.anchor} fill={C.green} fontSize={9} fontWeight={600}>{todayLabel}</text>}
</g>}
{yearTicks.map(d=>{const x=xScale(d);const anchor=x-12<LPAD?"start":x+12>W-RPAD?"end":"middle";return <text key={d.getTime()} x={x} y={H-LPAD+14} dominantBaseline="hanging" textAnchor={anchor} fill={C.t5} fontSize={9}>{d.getFullYear()}</text>;})}
{hoverPt&&<>
<line x1={xScale(hoverPt.date)} y1={RPAD*2} x2={xScale(hoverPt.date)} y2={H-LPAD} stroke={C.t4} strokeWidth={1} strokeDasharray="2 2"/>
<circle cx={xScale(hoverPt.date)} cy={yScale(hoverPt.balance)} r={4} fill={C.green} stroke={C.bg} strokeWidth={2}/>
</>}
</>}
{chartView==='split'&&combinedData.map((d,i)=>{
const x=barX(i);
const chartH=H-LPAD-RPAD*2;
const sd=scActive&&scCombinedData?scCombinedData[i]:null;
const bars=sd||d;
const intH=(bars.interest/maxStack)*chartH;
const prinH=(bars.principal/maxStack)*chartH;
const lumpH=(bars.lump/maxStack)*chartH;
const splitY=H-LPAD-(d.principal/maxStack)*chartH-(d.lump/maxStack)*chartH;
return(
<g key={i}>
<rect x={x} y={H-LPAD-intH-prinH-lumpH} width={barW} height={intH} rx={1} fill={C.red} opacity={.8}/>
<rect x={x} y={H-LPAD-prinH-lumpH} width={barW} height={prinH} rx={1} fill={C.green} opacity={.8}/>
{bars.lump>0&&<rect x={x} y={H-LPAD-lumpH} width={barW} height={lumpH} rx={1} fill={C.purple} opacity={.9}/>}
{sd&&<line x1={x} y1={splitY} x2={x+barW} y2={splitY} stroke={C.amber} strokeWidth={1} opacity={.6}/>}
</g>
);
})}
{chartView==='split'&&combinedData.length>0&&<g pointerEvents="none">
<line x1={barX(curYearBarIdx)+barW/2} y1={RPAD*2} x2={barX(curYearBarIdx)+barW/2} y2={H-LPAD} stroke={C.t2} strokeWidth={1} strokeDasharray="2 3" opacity={.8}/>
<text x={barX(curYearBarIdx)+barW/2+3} y={RPAD*2+8} textAnchor="start" fill={C.t2} fontSize={9}>Today</text>
</g>}
{chartView==='split'&&combinedData.map((d,i)=>i%5===0?<text key={i} x={barX(i)+barW/2} y={H-LPAD+14} dominantBaseline="hanging" textAnchor={i===0?"start":"middle"} fill={C.t5} fontSize={9}>{d.start.getFullYear()}</text>:null)}
{hoverBar&&<line x1={barX(hoverIdx)+barW/2} y1={RPAD*2} x2={barX(hoverIdx)+barW/2} y2={H-LPAD} stroke={C.t4} strokeWidth={1} strokeDasharray="2 2"/>}
</svg>
</div>
{hoverPt&&(()=>{const sc=scTimeline&&hoverPt.fi!=null?scTimeline[hoverPt.fi]:null;const st=stressTimeline&&hoverPt.fi!=null?stressTimeline[hoverPt.fi]:null;return(
<div style={{background:C.border,border:`1px solid ${C.t5}`,borderRadius:10,padding:"10px 14px",marginTop:8,display:"flex",gap:16,flexWrap:"wrap"}}>
<div style={{fontSize:12,fontWeight:700,color:C.t1,minWidth:"100%"}}>{MON_SHORT[hoverPt.date.getMonth()]} {hoverPt.date.getFullYear()} <span style={{fontSize:10,fontWeight:600,color:C.t3}}>· {hoverPt.isToday?"today":hoverPt.isPast?"scheduled":"projected"}</span></div>
{[{l:"Balance",v:fmt(hoverPt.balance),c:C.green},...(sc?[{l:"Sc. balance",v:fmt(sc.balance),c:C.purple}]:[]),...(st?[{l:"+1% balance",v:fmt(st.balance),c:C.red}]:[])].map(s=>(
<div key={s.l}><div style={{fontSize:10,color:C.t3}}>{s.l}</div><Mono color={s.c} size={12}>{s.v}</Mono></div>
))}
</div>);})()}
{hoverBar&&(
<div style={{background:C.border,border:`1px solid ${C.t5}`,borderRadius:10,padding:"10px 14px",marginTop:8,display:"flex",gap:16,flexWrap:"wrap"}}>
<div style={{fontSize:12,fontWeight:700,color:C.t1,minWidth:"100%"}}>{fmtMonYY(hoverBar.start)}–{fmtMonYY(hoverBar.end)}</div>
{[{l:"Balance",v:fmt(hoverBar.balance),c:C.green},{l:"Interest",v:fmt(hoverBar.interest),c:C.red},{l:"Principal",v:fmt(hoverBar.principal),c:C.green},...(hoverBar.lump>0?[{l:"Lump sum",v:fmt(hoverBar.lump),c:C.purple}]:[]),...(scActive&&scCombinedData&&scCombinedData[hoverIdx]?[{l:"Sc. balance",v:fmt(scCombinedData[hoverIdx].balance),c:C.purple},{l:"Sc. interest",v:fmt(scCombinedData[hoverIdx].interest),c:C.purple}]:[])].map(s=>(
<div key={s.l}><div style={{fontSize:10,color:C.t3}}>{s.l}</div><Mono color={s.c} size={12}>{s.v}</Mono></div>
))}
</div>
)}
<div style={{display:"flex",gap:12,marginTop:10,flexWrap:"wrap",fontSize:10,color:C.t3}}>
{chartView==="balance"&&<><div style={{display:"flex",alignItems:"center",gap:5}}><span style={{width:16,height:2,background:C.green,display:"inline-block",borderRadius:1}}/>Balance</div>{whatIf.active&&<div style={{display:"flex",alignItems:"center",gap:5}}><span style={{width:16,height:2,background:C.purple,display:"inline-block",borderRadius:1}}/>Scenario</div>}{stressOn&&<div style={{display:"flex",alignItems:"center",gap:5}}><span style={{width:16,height:0,borderTop:`2px dashed ${C.red}`,display:"inline-block"}}/>Rates +1%</div>}<div style={{display:"flex",alignItems:"center",gap:5}}><span style={{width:8,height:8,background:C.amber,display:"inline-block",borderRadius:"50%"}}/>Rate change</div><div style={{display:"flex",alignItems:"center",gap:5}}><span style={{width:8,height:8,background:C.purple,display:"inline-block",borderRadius:"50%"}}/>Lump sum</div></>}
{chartView==="split"&&<>
<div style={{display:"flex",alignItems:"center",gap:5}}><span style={{width:10,height:10,background:C.red,display:"inline-block",borderRadius:2}}/>Interest</div>
<div style={{display:"flex",alignItems:"center",gap:5}}><span style={{width:10,height:10,background:C.green,display:"inline-block",borderRadius:2}}/>Principal</div>
<div style={{display:"flex",alignItems:"center",gap:5}}><span style={{width:10,height:10,background:C.purple,display:"inline-block",borderRadius:2}}/>Lump sum</div>
{scActive&&<div style={{display:"flex",alignItems:"center",gap:5}}><span style={{width:16,height:2,background:C.amber,display:"inline-block",borderRadius:1,opacity:.7}}/>Base split</div>}
{scActive&&<div style={{fontSize:10,color:C.purple,marginLeft:"auto"}}>Showing what-if scenario</div>}
</>}
</div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:16}}>
{(scActive?[
{label:"Interest over life",val:fmt(scCombinedLifeInterest),color:C.purple,pct:fmtN(scCombinedLifeInterest/scCombinedTotalCost*100),barColor:C.purple,diff:`save ${fmt(combinedTotalInterest-scCombinedTotalInterest)}`},
{label:"Balance remaining",val:fmt(combinedBalanceToday),color:C.green,pct:fmtN(combinedBalanceToday/scCombinedTotalCost*100),barColor:C.green},
]:[
{label:`Interest over life${interestPaid.est?" (est.)":""}`,val:fmt(combinedLifeInterest),color:C.red,pct:fmtN(combinedLifeInterest/combinedTotalCost*100),barColor:C.red},
{label:"Balance remaining",val:fmt(combinedBalanceToday),color:C.green,pct:fmtN(combinedBalanceToday/combinedTotalCost*100),barColor:C.green},
]).map(s=>(
<div key={s.label} style={{background:C.bg,border:`1px solid ${scActive&&s.diff?'rgba(167,139,250,.25)':C.border}`,borderRadius:12,padding:"12px 14px"}}>
<div style={{fontSize:10,color:C.t3,marginBottom:6,textTransform:"uppercase",letterSpacing:".06em"}}>{s.label}</div>
<Mono color={s.color} size={16}>{s.val}</Mono>
<div style={{fontSize:11,color:C.t4,marginTop:3}}>{s.pct}% of total cost</div>
{s.diff&&<div style={{fontSize:11,color:C.purple,marginTop:2,fontWeight:600}}>{s.diff}</div>}
<div style={{height:4,background:C.border,borderRadius:2,marginTop:8,overflow:"hidden"}}><div style={{height:"100%",width:`${s.pct}%`,background:s.barColor,borderRadius:2}}/></div>
</div>
))}
</div>
<HomeEquityBreakdown loanCfg={loanCfg} portions={portions} liveBalance={combinedBalanceToday} assets={assets} liabilities={liabilities} onAddPrice={()=>{setLoanCfgD(loanCfg);setShowSetup(true);setTimeout(()=>{const el=document.getElementById('loan-purchase-price');if(el){el.scrollIntoView({block:'center'});el.focus();}},50);}}/>
<div style={{marginTop:16}}>
<Row mb={10}><div style={{fontSize:12,fontWeight:700,color:C.t2}}>Mortgage Portions</div><button onClick={()=>setShowAddPortion(v=>!v)} className={`rb ${showAddPortion?"on":""}`}>+ Add Portion</button></Row>
{showAddPortion&&(
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:10,padding:14,marginBottom:10}}>
<div style={{marginBottom:10}}><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Label</label><input className="fi" placeholder="e.g. 1yr fixed portion" value={newPortion.label} onChange={e=>setNewPortion(p=>({...p,label:e.target.value}))} style={{padding:"8px 12px"}}/></div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Principal ($)</label><input className="fi" type="text" inputMode="decimal" value={newPortion.principal} onFocus={e=>e.target.select()} onChange={e=>setNewPortion(p=>({...p,principal:typed(e)}))} style={{padding:"8px 12px"}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Rate (%)</label><input className="fi" type="text" inputMode="decimal" value={newPortion.annualRate} onFocus={e=>e.target.select()} onChange={e=>setNewPortion(p=>({...p,annualRate:typed(e)}))} style={{padding:"8px 12px"}}/></div>
</div>
<div style={{marginBottom:10}}><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Fixed until (optional)</label><input className="fi" type="date" value={newPortion.fixedUntil} onChange={e=>setNewPortion(p=>({...p,fixedUntil:e.target.value}))} style={{padding:"8px 12px"}}/></div>
<GradBtn onClick={()=>{if(!newPortion.label||!newPortion.principal)return;setPortions(prev=>[...prev,{id:Date.now(),label:newPortion.label,principal:Number(newPortion.principal)||0,annualRate:Number(newPortion.annualRate)||0,fixedUntil:newPortion.fixedUntil,rateChanges:[],lumpSums:[]}]);setNewPortion({label:'',principal:'',annualRate:'',fixedUntil:''});setShowAddPortion(false);}}>Add Portion</GradBtn>
</div>
)}
{portions.length===0&&<div style={{fontSize:12,color:C.t5,fontStyle:"italic"}}>No portions yet — add one to start tracking your mortgage.</div>}
{portions.length>0&&<PayDownOrInvest portions={portions} portionStates={portionStates} plan={freedomPlan&&freedomPlan.r!=null?freedomPlan:null}/>}
{portions.map(p=>{
const bal=portionSchedules.find(x=>x.id===p.id)?.startBalance??(Number(p.principal)||0);
const pst=portionStates.find(x=>x.id===p.id)?.state;
const expanded=expandedPortionId===p.id;
const ended=fixedTermEnded(p,loanCfg);
return(
<div key={p.id} style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:10,padding:14,marginBottom:10}}>
{ended&&<button onClick={()=>{setExpandedPortionId(p.id);setRateFormReq({id:p.id,date:p.fixedUntil,n:Date.now()});}} style={{width:"100%",textAlign:"left",display:"flex",alignItems:"center",gap:8,background:"rgba(251,191,36,.1)",border:`1px solid rgba(251,191,36,.35)`,borderRadius:8,padding:"8px 10px",marginBottom:10,cursor:"pointer",color:C.amber,fontSize:12,fontWeight:600,fontFamily:F.sans}}><span>⚠️</span><span>Fixed term ended. Enter your new rate</span><span style={{marginLeft:"auto",fontSize:11,color:C.t3,fontWeight:400}}>ended {p.fixedUntil} ›</span></button>}
<Row mb={expanded?10:0}>
<div><div style={{fontSize:13,fontWeight:700,color:C.t1}}>{p.label}</div><div style={{fontSize:11,color:C.t4,marginTop:2}}>{fmt(Number(p.principal)||0)} @ {Number(p.annualRate)||0}%{p.fixedUntil?` · fixed until ${p.fixedUntil}`:''}{p.akahuAccountId&&<span style={{fontSize:10,color:C.cyan,marginLeft:6}}>Live · {akahuBalances.find(a=>a.id===p.akahuAccountId)?.name||''}</span>}</div>{pst&&pst.repayment>0&&<div style={{fontSize:11,color:C.t3,marginTop:2}}>{fmt(pst.repayment)} {freqInfo.adj.toLowerCase()} <span style={{fontSize:10,color:pst.repaymentSource==="detected"?C.cyan:pst.repaymentSource==="manual"?C.purple:C.t4,border:`1px solid currentColor`,borderRadius:6,padding:"0 5px",marginLeft:4}}>{pst.repaymentSource}</span></div>}</div>
<div style={{display:'flex',gap:6,alignItems:'center'}}>
<Mono color={C.green} size={13}>{fmt(bal)}</Mono>
<button onClick={()=>{setExpandedPortionId(expanded?null:p.id);setRateFormReq(null);}} className="rb">{expanded?'Close':'Manage'}</button>
<button onClick={()=>setPortions(prev=>prev.filter(x=>x.id!==p.id))} style={{background:'none',border:'none',color:C.t5,cursor:'pointer',fontSize:16}}>×</button>
</div>
</Row>
{offsetSavings[p.id]&&<div style={{fontSize:11,color:C.green,marginTop:6}}>Offset ({fmtS(pst.offsetBalance)}) saves {fmtS(offsetSavings[p.id].interest)} interest and {offsetSavings[p.id].months} month{offsetSavings[p.id].months===1?'':'s'}</div>}
{expanded&&<PortionDetail portion={p} loanCfg={loanCfg} updatePortion={updatePortion} akahuBalances={akahuBalances} state={pst} rateFormRequest={rateFormReq&&rateFormReq.id===p.id?rateFormReq:null}/>}
{expanded&&<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginTop:10,paddingTop:10,borderTop:`1px solid ${C.border}`}}>
<div style={{fontSize:11,color:C.t3,maxWidth:'75%'}}>Not used to buy the house? (e.g. a top-up. Shown as other borrowing in your home equity, not taken off your deposit)</div>
<button aria-label="Not used to buy the house" onClick={()=>updatePortion(p.id,x=>({...x,notForPurchase:x.notForPurchase?undefined:true}))} style={{background:p.notForPurchase?'rgba(110,231,183,.15)':'none',border:`1px solid ${p.notForPurchase?C.green:C.t5}`,borderRadius:6,padding:'4px 10px',color:p.notForPurchase?C.green:C.t4,fontSize:11,fontWeight:600,cursor:'pointer',flexShrink:0}}>{p.notForPurchase?'Yes':'No'}</button>
</div>}
{pst&&pst.balance>0&&<RefixPlanner portion={p} state={pst} schedule={portionSchedules.find(x=>x.id===p.id)?.schedule||[]} rates={carded.rates||{}} setRates={setCardedRate} ratesEnteredAt={carded.enteredAt} updatePortion={updatePortion} splitPortion={splitPortion}/>}
</div>
);
})}
</div>
</div>
</div>
);
}

// Connected bank accounts not already counted through a linked asset or liability. Net worth only.
const NOT_BANK_TYPES=new Set(['LOAN','KIWISAVER','INVESTMENT','REWARDS','FOREIGN']);
function unlinkedBankAccounts(balances,accountMap,assets,liabilities){
if(!AKAHU_ENABLED)return[];
const linked=new Set([...assets,...liabilities].map(x=>x.akahuAccountId).filter(Boolean));
return(balances||[]).filter(b=>b.balance!=null&&!linked.has(b.id)&&!NOT_BANK_TYPES.has((b.type||'').toUpperCase())&&!['balance_only','loan'].includes((accountMap[b.id]||{}).treat));
}
const sumBalances=list=>Math.round(list.reduce((s,b)=>s+(Number(b.balance)||0),0)*100)/100;
// An account Akahu can no longer update: inactive, or its balance hadn't refreshed for 7 days when the app
// last synced. Returns the message, or null. Missing details mean no warning.
function staleMessage(b,lastSynced){
if(!b)return null;
const at=b.refreshed?new Date(b.refreshed):null;const known=!!at&&!isNaN(at);
const asOf=lastSynced&&!isNaN(new Date(lastSynced))?new Date(lastSynced):new Date();
if((b.status||'').toUpperCase()!=='INACTIVE'&&!(known&&(asOf-at)/DAY_MS>=7))return null;
return known?`${b.name} last updated ${at.getDate()} ${MON_SHORT[at.getMonth()]}${at.getFullYear()!==asOf.getFullYear()?` ${at.getFullYear()}`:''}.`:`${b.name} has stopped updating.`;
}
function StaleAccount({account,lastSynced}){
const msg=staleMessage(account,lastSynced);if(!msg)return null;
return<div data-testid="stale-account" style={{fontSize:10,color:C.amber,marginTop:3,lineHeight:1.4}}>{msg} <a href="https://my.akahu.nz/connections" target="_blank" rel="noopener noreferrer" style={{color:C.amber}}>Reconnect in Akahu</a></div>;
}
// ── NET WORTH ─────────────────────────────────────────────────
function NetWorthWidget({assets,setAssets,liabilities,setLiabilities,snapshots,setSnapshots,setSnapshotSkipMonth=()=>{},akahuBalances=[],lastSynced=null,syncedTransactions=[],entries=[],freedomMapCfg,setFreedomMapCfg,retirementCfg,setRetirementCfg,kiwisaverCfg={...DEFAULT_KS_CFG},setKiwisaverCfg=()=>{},mortgagePortions=[],mortgageLoanCfg=DEFAULT_LOAN_CFG,upcomingPayments=[],akahuAccountMap={},displayPeriod,actualsMode,actualsOffset=0,inflationHistory,setInflationHistory,investmentMilestones,setInvestmentMilestones}){
const[editMode,setEditMode]=useState(false);
const[hoverSnap,setHoverSnap]=useState(null);
const[showRetirement,setShowRetirement]=useState(false);
const[showCompositionLegend,setShowCompositionLegend]=useState(false);
const[showRealNW,setShowRealNW]=useState(false);
const[showInflationHistory,setShowInflationHistory]=useState(false);
const[showAssumptions,setShowAssumptions]=useState(false);
const[showAddMilestone,setShowAddMilestone]=useState(false);
const[newMilestone,setNewMilestone]=useState({amount:'',label:''});
const[showAllSnapshots,setShowAllSnapshots]=useState(false);
const[showFreedomMapDetails,setShowFreedomMapDetails]=useState(false);
const[showMilestonesSection,setShowMilestonesSection]=useState(false);
const withdrawalRate=Number(retirementCfg.withdrawalRate)||0.035;
const nominalReturn=retirementCfg.nominalReturn??'7.0';
const inflationRate=retirementCfg.inflationRate??'2.5';
const useCustomTarget=retirementCfg.useCustomTarget??false;
const customTarget=retirementCfg.customTarget??'';
const setWithdrawalRate=v=>setRetirementCfg(c=>({...c,withdrawalRate:v}));
const setRet=(k,v)=>setRetirementCfg(c=>({...c,[k]:v}));
const setNominalReturn=v=>setRetirementCfg(c=>({...c,nominalReturn:v}));
const setInflationRate=v=>setRetirementCfg(c=>({...c,inflationRate:v}));
const setUseCustomTarget=v=>setRetirementCfg(c=>({...c,useCustomTarget:typeof v==='function'?v(c.useCustomTarget??false):v}));
const setCustomTarget=v=>setRetirementCfg(c=>({...c,customTarget:v}));
const bankAccounts=useMemo(()=>unlinkedBankAccounts(akahuBalances,akahuAccountMap,assets,liabilities),[akahuBalances,akahuAccountMap,assets,liabilities]);
const bankTotal=sumBalances(bankAccounts);
const[showBankAccounts,setShowBankAccounts]=useState(false);
const totalAssets=assets.reduce((s,a)=>s+num(a.value),0)+bankTotal;
const totalLiabs=liabilities.reduce((s,l)=>s+num(l.value),0);
const sortedAssets=useMemo(()=>[...assets].sort((a,b)=>(Number(b.value)||0)-num(a.value)),[assets]);
const sortedLiabilities=useMemo(()=>[...liabilities].sort((a,b)=>(Number(b.value)||0)-num(a.value)),[liabilities]);
const netWorth=totalAssets-totalLiabs;
const equityPct=totalAssets>0?(totalAssets-totalLiabs)/totalAssets*100:0;
const freedomFundTotal=useMemo(()=>assets.filter(a=>a.splitCategory==='freedom_fund').reduce((s,a)=>s+num(a.value),0),[assets]);
const emergencyFundTotal=useMemo(()=>assets.filter(a=>a.isEmergencyFund).reduce((s,a)=>s+num(a.value),0),[assets]);
const monthlyNoFrills=useMemo(()=>entries.filter(e=>e.type==='expense'&&e.recur!=='One-off'&&!SAVINGS_CATS.has(e.category)).reduce((s,e)=>s+periodAmt(e,30.44),0),[entries]);
const monthlyIncome=useMemo(()=>entries.filter(e=>e.type==='income'&&e.recur!=='One-off').reduce((s,e)=>s+periodAmt(e,30.44),0),[entries]);
const recent=useMemo(()=>recentActuals(syncedTransactions),[syncedTransactions]);
const budgetGap=monthlyIncome-monthlyNoFrills;
const monthlySpend=recent?recent.trueExp*PER_MONTH:monthlyNoFrills;
const monthlyGap=recent?(recent.income-recent.trueExp)*PER_MONTH:budgetGap;
const debtThreshold=Number(freedomMapCfg.debtThreshold)||6;
const expensiveDebts=useMemo(()=>liabilities.filter(l=>(Number(l.interestRate)||0)>debtThreshold&&num(l.value)>0),[liabilities,debtThreshold]);
const starterBuffer=Number(freedomMapCfg.starterBuffer)||0;
const bufferMonths=Number(freedomMapCfg.bufferMonths)||3;
const fullBufferTarget=monthlySpend*bufferMonths;
// Invested in at least three of the last four full pay cycles; before there are three, the budget decides.
const investing=useMemo(()=>{
const cycles=recentCycles(syncedTransactions,4);
if(cycles.length>=3){const n=cycles.filter(txs=>txs.some(t=>INVEST_CATS.has(t.ledgerlyCategory))||ksForPeriod(kiwisaverCfg,{actuals:true,txs}).total>0).length;return{done:n>=3,text:`Invested in ${n} of your last ${cycles.length} pay cycles`};}
const amt=entries.filter(e=>e.type==='expense'&&e.recur!=='One-off'&&INVEST_CATS.has(e.category)).reduce((s,e)=>s+periodAmt(e,14),0)+ksForPeriod(kiwisaverCfg,{pDays:14}).total;
return{done:amt>0,text:amt>0?`${fmt(amt)} a fortnight in your budget`:'Nothing invested in your budget'};
},[syncedTransactions,entries,kiwisaverCfg]);
const[showKiwiSaver,setShowKiwiSaver]=useState(false);
const ksPP=ksPerPay({...kiwisaverCfg,enabled:true});
const setKs=(k,v)=>setKiwisaverCfg(c=>changeKsCfg(c,{[k]:v}));
const splitBuckets=useMemo(()=>{
const buckets={freedom_fund:0,valuable_liability:0,cash:0,debt:0,uncategorised:0};
const offsetByAsset={};
liabilities.forEach(l=>{
const val=num(l.value);
const target=l.offsetsAssetId?String(l.offsetsAssetId):null;
if(target&&assets.some(a=>String(a.id)===target)){
offsetByAsset[target]=(offsetByAsset[target]||0)+val;
}else{
buckets.debt+=val;
}
});
assets.forEach(a=>{
const gross=num(a.value);
const offset=offsetByAsset[String(a.id)]||0;
const equity=gross-offset;
const key=a.splitCategory&&buckets.hasOwnProperty(a.splitCategory)?a.splitCategory:'uncategorised';
if(equity>=0){
buckets[key]+=equity;
}else{
buckets.debt+=Math.abs(equity);
}
});
if(bankTotal>=0)buckets.cash+=bankTotal;else buckets.debt+=-bankTotal;
return buckets;
},[assets,liabilities,bankTotal]);
const splitTotal=Object.values(splitBuckets).reduce((s,v)=>s+v,0);
const sortedMilestones=useMemo(()=>[...investmentMilestones].sort((a,b)=>(Number(a.amount)||0)-(Number(b.amount)||0)),[investmentMilestones]);
const milestoneStages=sortedMilestones.map(m=>{
const amt=Number(m.amount)||0;
return{
key:`milestone-${m.id}`,
label:m.label&&m.label.trim()?m.label.trim():fmtS(amt),
done:freedomFundTotal>=amt,
detail:`${fmt(freedomFundTotal)} of ${fmt(amt)} invested`,
};
});
const plan=useMemo(()=>buildFreedomPlan({assets,entries,transactions:syncedTransactions,freedomMapCfg,retirementCfg,kiwisaverCfg,mortgagePortions,mortgageLoanCfg,akahuBalances,upcomingPayments,accountMap:akahuAccountMap}),[assets,entries,syncedTransactions,freedomMapCfg,retirementCfg,kiwisaverCfg,mortgagePortions,mortgageLoanCfg,akahuBalances,upcomingPayments,akahuAccountMap]);
const accessibleNow=plan.p.accessible0,kiwisaverNow=plan.p.ks0;
const thisYearNum=parseDt(todayStr).getFullYear();
const freedomFreedomStage=plan.ready?[{
key:'freedom',
label:'Financial Freedom',
done:plan.freedomYear!=null&&plan.freedomYear<=thisYearNum,
detail:`${fmt(accessibleNow)} of ${fmt(plan.needNow)} accessible needed`,
}]:[];
const freedomStages=[
{key:'gap',label:'Gap',done:monthlyGap>0,detail:`${monthlyGap>0?`+${fmt(monthlyGap)}/mo spare`:`${fmt(Math.abs(monthlyGap))}/mo short, spending exceeds income`} ${recent?`over your last ${recent.cycles} pay cycles · budget ${budgetGap<0?'−':'+'}${fmt(Math.abs(budgetGap))}/mo`:'in your budget (needs three full pay cycles of transactions to use actual figures)'}`},
{key:'starter',label:'Starter',done:emergencyFundTotal>=starterBuffer&&starterBuffer>0,detail:`${fmt(emergencyFundTotal)} of ${fmt(starterBuffer)} starter buffer`},
{key:'debt',label:'Debt',done:expensiveDebts.length===0,detail:expensiveDebts.length===0?`No debt above ${debtThreshold}%`:`${expensiveDebts.length} debt${expensiveDebts.length>1?'s':''} above ${debtThreshold}%: ${expensiveDebts.map(l=>l.label).join(', ')}`},
{key:'buffer',label:'Buffer',done:fullBufferTarget>0&&emergencyFundTotal>=fullBufferTarget,detail:fullBufferTarget>0?`${fmt(emergencyFundTotal)} of ${fmt(fullBufferTarget)} (${bufferMonths} months)`:'Add recurring expense entries to set this target'},
{key:'invest',label:'Invest',done:investing.done,detail:`${investing.text}${freedomFundTotal>0?` · ${fmt(freedomFundTotal)} total`:''}`},
...milestoneStages,
...freedomFreedomStage,
];
const currentStageIdx=freedomStages.findIndex(s=>!s.done);
const feeStats=useMemo(()=>{
const ff=assets.filter(a=>a.splitCategory==='freedom_fund');
const withFee=ff.filter(a=>a.feeOcf!=null&&a.feeOcf!==''&&num(a.value)>0);
const untagged=ff.length-withFee.length;
const base=withFee.reduce((s,a)=>s+num(a.value),0);
if(base<=0)return{hasData:false,untagged,ffCount:ff.length};
const weighted=withFee.reduce((s,a)=>s+num(a.value)*(Number(a.feeOcf)||0),0)/base;
const annualCost=base*(weighted/100);
const BENCH=0.20,YEARS=30;
const nom=(parseFloat(nominalReturn)||0)/100;
const grossAt=f=>base*Math.pow(1+Math.max(0,nom-(f/100)),YEARS);
const drag=Math.max(0,grossAt(BENCH)-grossAt(weighted));
return{hasData:true,weighted,annualCost,base,drag,untagged,ffCount:ff.length,years:YEARS,bench:BENCH};
},[assets,nominalReturn]);
const updateAsset=(id,field,val)=>setAssets(as=>as.map(a=>a.id===id?{...a,[field]:val}:a));
const updateLiab=(id,field,val)=>setLiabilities(ls=>ls.map(l=>l.id===id?{...l,[field]:val}:l));
const displaySnaps=useMemo(()=>{
if(!showRealNW)return snapshots;
const today=parseDt(todayStr);
const fallbackPct=parseFloat(inflationRate)||0;
return snapshots.map(s=>{
const mult=inflationMultiplier(parseDt(s.date),today,inflationHistory,fallbackPct);
return{...s,netWorth:s.netWorth*mult};
});
},[snapshots,showRealNW,inflationHistory,inflationRate]);
const inflationYears=useMemo(()=>{
const nowYear=new Date().getFullYear();
const earliestSnapYear=snapshots.length?Math.min(...snapshots.map(s=>parseDt(s.date).getFullYear())):nowYear-4;
const startYear=Math.min(earliestSnapYear,nowYear-4);
const years=[];
for(let y=nowYear;y>=startYear;y--)years.push(y);
return years;
},[snapshots]);
const chartSnaps=displaySnaps;
const W=360,H=120,PAD=28,RPAD=10;
const allVals=chartSnaps.map(s=>s.netWorth);
const minV=Math.min(...allVals,0);
const maxV=Math.max(...allVals,1);
const range=maxV-minV||1;
const xS=i=>PAD+i*(W-PAD-RPAD)/(Math.max(chartSnaps.length-1,1));
const yS=v=>H-PAD-((v-minV)/range)*(H-PAD*2);
const linePts=chartSnaps.map((s,i)=>`${xS(i)},${yS(s.netWorth)}`).join(" ");
const snapFirst=displaySnaps.length?displaySnaps[0]:null;
const snapLast=displaySnaps.length?displaySnaps[displaySnaps.length-1]:null;
const snapPrev=displaySnaps.length>=2?displaySnaps[displaySnaps.length-2]:null;
const changeAll=snapFirst&&snapLast?snapLast.netWorth-snapFirst.netWorth:0;
const pctAll=snapFirst&&snapFirst.netWorth!==0?(changeAll/Math.abs(snapFirst.netWorth))*100:0;
const changeLast=snapPrev&&snapLast?snapLast.netWorth-snapPrev.netWorth:0;
const pctLast=snapPrev&&snapPrev.netWorth!==0?(changeLast/Math.abs(snapPrev.netWorth))*100:0;
const nwColor=changeAll>=0?C.green:C.red;
return(
<div>
<div className="card">
<Row mb={16}>
<div>
<Label color={C.t3} mb={2}>Net Worth</Label>
<Mono color={netWorth>=0?C.green:C.red} size={26}>{netWorth<0?"−":""}{fmt(netWorth)}</Mono>
</div>
<Btn onClick={()=>setEditMode(e=>!e)} bg={editMode?"rgba(110,231,183,.15)":C.border} border={editMode?C.green:C.t5} color={editMode?C.green:C.t2}>{editMode?"✓ Done":(<span style={{display:'flex',alignItems:'center',gap:5}}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>Edit</span>)}</Btn>
</Row>
<div style={{marginBottom:18}}>
<div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.t3,marginBottom:6}}><span>Equity {fmtN(equityPct)}%</span><span>Liabilities {fmtN(100-equityPct)}%</span></div>
<div style={{height:10,background:C.border,borderRadius:5,overflow:"hidden",display:"flex"}}>
<div style={{height:"100%",width:`${equityPct}%`,background:`linear-gradient(90deg,${C.green},#3b82f6)`,borderRadius:5,transition:"width .6s ease"}}/>
</div>
</div>
{splitTotal>0&&(
<div style={{marginBottom:18}}>
<div style={{fontSize:11,color:C.t3,marginBottom:6,textTransform:'uppercase',letterSpacing:'.06em',fontWeight:700}}>Composition</div>
<div style={{height:10,background:C.border,borderRadius:5,overflow:'hidden',display:'flex'}}>
{SPLIT_CATS.map(s=>splitBuckets[s.key]>0&&(
<div key={s.key} style={{height:'100%',width:`${(splitBuckets[s.key]/splitTotal)*100}%`,background:s.color,transition:'width .6s ease'}}/>
))}
{splitBuckets.uncategorised>0&&(
<div style={{height:'100%',width:`${(splitBuckets.uncategorised/splitTotal)*100}%`,background:C.t5,transition:'width .6s ease'}}/>
)}
</div>
<div onClick={()=>setShowCompositionLegend(v=>!v)} style={{display:'flex',alignItems:'center',gap:6,marginTop:8,cursor:'pointer'}}>
<span style={{fontSize:10,color:C.t4,fontWeight:600}}>Key</span>
<span style={{color:C.t4,fontSize:10,display:'inline-block',transform:showCompositionLegend?'rotate(180deg)':'rotate(0deg)',transition:'transform .2s'}}>▾</span>
</div>
<div style={{fontSize:10,color:C.t5,marginTop:6,fontStyle:'italic'}}>Assets with a loan secured against them (like your home) are shown at equity — value minus what's still owed. Link a liability to its asset in edit mode.</div>
{showCompositionLegend&&(
<div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:6,fontSize:10,color:C.t3}}>
{SPLIT_CATS.map(s=>splitBuckets[s.key]>0&&(
<div key={s.key} style={{display:'flex',alignItems:'center',gap:4}}>
<span style={{width:8,height:8,background:s.color,borderRadius:2,display:'inline-block'}}/>
{s.label} <Mono color={C.t2} size={10}>{fmtS(splitBuckets[s.key])}</Mono> ({fmtN((splitBuckets[s.key]/splitTotal)*100)}%)
</div>
))}
{splitBuckets.uncategorised>0&&(
<div style={{display:'flex',alignItems:'center',gap:4}}>
<span style={{width:8,height:8,background:C.t5,borderRadius:2,display:'inline-block'}}/>
Uncategorised <Mono color={C.t4} size={10}>{fmtS(splitBuckets.uncategorised)}</Mono> ({fmtN((splitBuckets.uncategorised/splitTotal)*100)}%)
</div>
)}
</div>
)}
</div>
)}
{editMode?(
<div style={{marginBottom:16}}>
<div style={{background:"rgba(110,231,183,.06)",border:`1px solid rgba(110,231,183,.15)`,borderRadius:12,padding:"12px 14px",marginBottom:10}}>
<div style={{fontSize:12,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:6}}>Assets <Mono color={C.green} size={14}>{fmt(totalAssets)}</Mono></div>
{assets.map(a=>(
<div key={a.id} style={{marginTop:6}}>
<div style={{display:"flex",alignItems:"center",gap:6}}>
<input className="ci" value={a.label} placeholder="Asset name" onChange={e=>updateAsset(a.id,"label",e.target.value)} style={{flex:1,minWidth:0,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:"6px 8px",color:C.t1,fontSize:16,boxSizing:"border-box"}}/>
<input className="ci" type="text" inputMode="decimal" value={a.value===0?"":a.value} placeholder="0" onFocus={e=>e.target.select()} onChange={e=>updateAsset(a.id,"value",typed(e))} style={{width:88,flexShrink:0,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:"6px 8px",color:C.green,fontSize:16,fontFamily:F.mono,textAlign:"right",boxSizing:"border-box"}}/>
<button onClick={()=>setAssets(as=>as.filter(x=>x.id!==a.id))} style={{background:"none",border:"none",color:C.t4,cursor:"pointer",fontSize:16,lineHeight:1,flexShrink:0}}>×</button>
</div>
{AKAHU_ENABLED&&<select value={a.akahuAccountId||''} onChange={e=>updateAsset(a.id,'akahuAccountId',e.target.value)} style={{width:'100%',marginTop:4,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:'4px 8px',color:C.t3,fontSize:12,boxSizing:'border-box'}}>
<option value=''>— no account link —</option>
{akahuBalances.filter(b=>b.type!=='LOAN').map(b=>(
<option key={b.id} value={b.id}>{b.name} · ${b.balance?.toLocaleString('en-NZ',{minimumFractionDigits:2,maximumFractionDigits:2})}</option>
))}
</select>}
<select value={a.splitCategory||inferSplitCategory(a.label,false)} onChange={e=>updateAsset(a.id,'splitCategory',e.target.value)} style={{width:'100%',marginTop:4,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:'4px 8px',color:C.t3,fontSize:12,boxSizing:'border-box'}}>
<option value=''>— uncategorised —</option>
{SPLIT_CATS.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}
</select>
{(a.splitCategory||inferSplitCategory(a.label,false))==='freedom_fund'&&(
<input type="text" inputMode="decimal" placeholder="Fund fee / OCF % (e.g. 0.20)" value={a.feeOcf==null?'':a.feeOcf} onFocus={e=>e.target.select()} onChange={e=>updateAsset(a.id,'feeOcf',typed(e))} style={{width:'100%',marginTop:4,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:'4px 8px',color:C.t3,fontSize:12,boxSizing:'border-box'}}/>
)}
<div onClick={()=>updateAsset(a.id,'isEmergencyFund',!a.isEmergencyFund)} style={{display:'flex',alignItems:'center',gap:6,cursor:'pointer',marginTop:4,padding:'2px 0'}}>
<div style={{width:14,height:14,borderRadius:3,border:`1px solid ${a.isEmergencyFund?C.green:C.t5}`,background:a.isEmergencyFund?'rgba(110,231,183,.15)':'none',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:10,color:C.green}}>{a.isEmergencyFund?'✓':''}</div>
<span style={{fontSize:10,color:C.t4}}>This is my emergency fund</span>
</div>
<div onClick={()=>updateAsset(a.id,'isKiwiSaver',!a.isKiwiSaver)} style={{display:'flex',alignItems:'center',gap:6,cursor:'pointer',marginTop:2,padding:'2px 0'}}>
<div style={{width:14,height:14,borderRadius:3,border:`1px solid ${a.isKiwiSaver?C.cyan:C.t5}`,background:a.isKiwiSaver?'rgba(6,182,212,.15)':'none',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:10,color:C.cyan}}>{a.isKiwiSaver?'✓':''}</div>
<span style={{fontSize:10,color:C.t4}}>KiwiSaver (locked until {Number(freedomMapCfg.superAge)||65})</span>
</div>
</div>
))}
<button onClick={()=>setAssets(as=>[...as,{id:Date.now(),label:"New Asset",value:0}])} style={{marginTop:10,background:"none",border:`1px solid ${C.border}`,borderRadius:6,padding:"5px 10px",color:C.t3,fontSize:11,cursor:"pointer",width:"100%"}}>+ Add Asset</button>
{bankAccounts.length>0&&<div style={{fontSize:10,color:C.t4,marginTop:8}}>Total includes {fmt(bankTotal)} in {bankAccounts.length} unlinked bank accounts, updated by sync.</div>}
</div>
<div style={{background:"rgba(251,113,133,.06)",border:`1px solid rgba(251,113,133,.15)`,borderRadius:12,padding:"12px 14px"}}>
<div style={{fontSize:12,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:6}}>Liabilities <Mono color={C.red} size={14}>{fmt(totalLiabs)}</Mono></div>
{liabilities.map(l=>(
<div key={l.id} style={{marginTop:6}}>
<div style={{display:"flex",alignItems:"center",gap:6}}>
<input className="ci" value={l.label} placeholder="Liability name" onChange={e=>updateLiab(l.id,"label",e.target.value)} style={{flex:1,minWidth:0,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:"6px 8px",color:C.t1,fontSize:16,boxSizing:"border-box"}}/>
<input className="ci" type="text" inputMode="decimal" value={l.value===0?"":l.value} placeholder="0" onFocus={e=>e.target.select()} onChange={e=>updateLiab(l.id,"value",typed(e))} style={{width:88,flexShrink:0,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:"6px 8px",color:C.red,fontSize:16,fontFamily:F.mono,textAlign:"right",boxSizing:"border-box"}}/>
<button onClick={()=>setLiabilities(ls=>ls.filter(x=>x.id!==l.id))} style={{background:"none",border:"none",color:C.t4,cursor:"pointer",fontSize:16,lineHeight:1,flexShrink:0}}>×</button>
</div>
{AKAHU_ENABLED&&<select value={l.akahuAccountId||''} onChange={e=>updateLiab(l.id,'akahuAccountId',e.target.value)} style={{width:'100%',marginTop:4,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:'4px 8px',color:C.t3,fontSize:12,boxSizing:'border-box'}}>
<option value=''>— no account link —</option>
{akahuBalances.map(b=>(
<option key={b.id} value={b.id}>{b.name} · ${Math.abs(b.balance||0).toLocaleString('en-NZ',{minimumFractionDigits:2,maximumFractionDigits:2})}</option>
))}
</select>}
<input type="text" inputMode="decimal" placeholder="Interest rate % (optional)" value={l.interestRate==null?'':l.interestRate} onFocus={e=>e.target.select()} onChange={e=>updateLiab(l.id,'interestRate',typed(e))} style={{width:'100%',marginTop:4,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:'4px 8px',color:C.t3,fontSize:12,boxSizing:'border-box'}}/>
<select value={l.offsetsAssetId||''} onChange={e=>updateLiab(l.id,'offsetsAssetId',e.target.value)} style={{width:'100%',marginTop:4,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:'4px 8px',color:C.t3,fontSize:12,boxSizing:'border-box'}}>
<option value=''>— not secured against an asset —</option>
{assets.map(a=><option key={a.id} value={a.id}>Secured against: {a.label}</option>)}
</select>
</div>
))}
<button onClick={()=>setLiabilities(ls=>[...ls,{id:Date.now(),label:"New Liability",value:0}])} style={{marginTop:10,background:"none",border:`1px solid ${C.border}`,borderRadius:6,padding:"5px 10px",color:C.t3,fontSize:11,cursor:"pointer",width:"100%"}}>+ Add Liability</button>
</div>
</div>
):(
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:16}}>
<div style={{background:"rgba(110,231,183,.06)",border:`1px solid rgba(110,231,183,.15)`,borderRadius:12,padding:"12px 14px"}}>
<div style={{fontSize:10,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:6}}>Total Assets</div>
<Mono color={C.green} size={16}>{fmt(totalAssets)}</Mono>
<div style={{marginTop:8}}>
{sortedAssets.map(a=>(
<Fragment key={a.id}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:6}}>
<span style={{fontSize:11,color:C.t3}}>{a.label}</span>
<span style={{fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",fontSize:11,color:C.green}}>{fmtS(num(a.value))}</span>
</div>
{a.akahuAccountId&&<StaleAccount account={akahuBalances.find(b=>b.id===a.akahuAccountId)} lastSynced={lastSynced}/>}
</Fragment>
))}
{bankAccounts.length>0&&<div data-testid="bank-accounts">
<div onClick={()=>setShowBankAccounts(v=>!v)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:6,cursor:"pointer"}}>
<span style={{fontSize:11,color:C.t3}}>Bank accounts ({bankAccounts.length}) {showBankAccounts?'▴':'▾'}</span>
<span style={{fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",fontSize:11,color:bankTotal<0?C.red:C.green}}>{bankTotal<0?'−':''}{fmtS(Math.abs(bankTotal))}</span>
</div>
{showBankAccounts&&bankAccounts.map(b=>(<div key={b.id} style={{display:"flex",justifyContent:"space-between",marginTop:4,paddingLeft:8,fontSize:10,color:C.t4}}><span>{b.name}</span><span>{b.balance<0?'−':''}{fmt(b.balance)}</span></div>))}
</div>}
</div>
</div>
<div style={{background:"rgba(251,113,133,.06)",border:`1px solid rgba(251,113,133,.15)`,borderRadius:12,padding:"12px 14px"}}>
<div style={{fontSize:10,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:6}}>Total Liabilities</div>
<Mono color={C.red} size={16}>{fmt(totalLiabs)}</Mono>
<div style={{marginTop:8}}>
{sortedLiabilities.map(l=>{
const glow=debtGlow(l.interestRate,debtThreshold);
return(
<Fragment key={l.id}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:6,borderRadius:6,padding:"3px 6px",margin:"3px -6px 0",...(glow?{boxShadow:glow.boxShadow,background:glow.background}:{})}}>
<span style={{fontSize:11,color:glow?C.red:C.t3,fontWeight:glow?600:400}}>{l.label}</span>
<span style={{fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",fontSize:11,color:C.red}}>{fmtS(num(l.value))}</span>
</div>
{l.akahuAccountId&&<StaleAccount account={akahuBalances.find(b=>b.id===l.akahuAccountId)} lastSynced={lastSynced}/>}
</Fragment>
);
})}
</div>
</div>
</div>
)}
</div>
<div className="card" style={{marginTop:-12}}>
<Row mb={14}>
<div><div style={{fontSize:13,fontWeight:700,marginBottom:2}}>Net Worth History</div><div style={{fontSize:11,color:C.t4}}>Auto-saved monthly</div></div>
<div style={{display:"flex",alignItems:"center",gap:8}}>
{snapshots.length>0&&<span style={{fontSize:11,color:C.t3}}>{snapshots.length} snapshot{snapshots.length!==1?"s":""}</span>}
{snapshots.length>0&&<button onClick={()=>{const snap={id:Date.now(),date:todayStr,netWorth,totalAssets,bankAccounts:bankTotal,totalLiabs,accessibleTotal:accessibleTotalOf(assets),kiwisaverTotal:kiwisaverTotalOf(assets),totalDebt:totalLiabs,freedomDateYear:plan.ready?plan.freedomYear:undefined,auto:false};setSnapshots(prev=>[...prev.filter(s=>s.date!==todayStr),snap].sort((a,b)=>a.date.localeCompare(b.date)));}} style={{background:"none",border:`1px solid ${C.t5}`,borderRadius:6,padding:"3px 8px",color:C.t4,fontSize:10,cursor:"pointer"}}>↻ Update</button>}
</div>
</Row>
{snapshots.length===0&&<div style={{textAlign:"center",padding:"32px 0",color:C.t5}}><div style={{fontSize:28,marginBottom:8}}>📈</div><div style={{fontSize:13,color:C.t4,marginBottom:4}}>First snapshot coming soon</div><div style={{fontSize:11,color:C.t5}}>Recorded automatically each month</div></div>}
{snapshots.length===1&&<div style={{textAlign:"center",padding:"20px 0",color:C.t4,fontSize:12}}><Mono color={C.green} size={18}>{fmt(snapshots[0].netWorth)}</Mono><div style={{color:C.t3,marginTop:4}}>{snapshots[0].date}</div><div style={{marginTop:8,fontSize:11,color:C.t5}}>Next month unlocks the chart</div></div>}
{snapshots.length>=2&&<>
<div style={{position:"relative"}} onMouseLeave={()=>setHoverSnap(null)}>
<svg width={W} height={H} style={{display:"block",width:"100%"}}>
<defs><linearGradient id="nwg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={nwColor} stopOpacity=".2"/><stop offset="100%" stopColor={nwColor} stopOpacity=".01"/></linearGradient></defs>
{minV<0&&<line x1={PAD} y1={yS(0)} x2={W-RPAD} y2={yS(0)} stroke={C.t5} strokeWidth={1} strokeDasharray="3 2"/>}
<path d={`${chartSnaps.map((s,i)=>`${i===0?"M":"L"}${xS(i)},${yS(s.netWorth)}`).join(" ")} L${xS(chartSnaps.length-1)},${H-PAD} L${xS(0)},${H-PAD} Z`} fill="url(#nwg)"/>
<polyline points={linePts} fill="none" stroke={nwColor} strokeWidth={2}/>
{chartSnaps.map((s,i)=>(
<text key={i} x={xS(i)} y={H-2} fill={C.t5} fontSize={7} textAnchor={i===0?"start":i===chartSnaps.length-1?"end":"middle"}>{s.date.slice(0,7)}</text>
))}
{chartSnaps.map((s,i)=>(
<circle key={i} cx={xS(i)} cy={yS(s.netWorth)} r={hoverSnap===i?5:3} fill={hoverSnap===i?nwColor:C.bg} stroke={nwColor} strokeWidth={1.5} style={{cursor:"pointer"}} onClick={()=>setHoverSnap(hoverSnap===i?null:i)}/>
))}
{hoverSnap!==null&&chartSnaps[hoverSnap]&&(()=>{
const s=chartSnaps[hoverSnap],cx=xS(hoverSnap),cy=yS(s.netWorth);
const tx=cx>W*.7?cx-108:cx+8,ty=cy<40?cy+8:cy-52;
return <g><rect x={tx} y={ty} width={100} height={40} rx={6} fill={C.card} stroke={C.border}/><text x={tx+8} y={ty+14} fill={C.t3} fontSize={9}>{s.date}</text><text x={tx+8} y={ty+30} fill={nwColor} fontSize={12} fontWeight="700" fontFamily="DM Sans" letterSpacing="-0.02em">{fmt(s.netWorth)}</text></g>;
})()}
</svg>
</div>
<div style={{display:'flex',alignItems:'center',gap:8,marginTop:8,marginBottom:4,flexWrap:'wrap'}}>
<button onClick={()=>setShowRealNW(v=>!v)} className={`rb ${showRealNW?'on':''}`} style={{fontSize:10}}>Today's $</button>
{showRealNW&&<span style={{fontSize:10,color:C.cyan}}>Adjusted for {inflationRate}% inflation</span>}
</div>
<div style={{marginTop:8}}>
<div onClick={()=>setShowInflationHistory(v=>!v)} style={{display:'flex',alignItems:'center',gap:6,cursor:'pointer'}}>
<span style={{fontSize:10,color:C.t4,fontWeight:600}}>Historical inflation rates</span>
<span style={{color:C.t4,fontSize:10,display:'inline-block',transform:showInflationHistory?'rotate(180deg)':'rotate(0deg)',transition:'transform .2s'}}>▾</span>
</div>
{showInflationHistory&&(
<div style={{marginTop:8,background:C.bg,border:`1px solid ${C.border}`,borderRadius:10,padding:'10px 12px'}}>
<div style={{fontSize:10,color:C.t5,marginBottom:8,lineHeight:1.5}}>Enter the real rate for any year to override the flat {inflationRate}% assumption for "Today's $" in that year specifically. Leave a year blank to use the flat assumption.</div>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
{inflationYears.map(y=>(
<div key={y} style={{display:'flex',alignItems:'center',gap:6}}>
<span style={{fontSize:11,color:C.t3,width:36,flexShrink:0}}>{y}</span>
<input className="fi" type="text" inputMode="decimal" placeholder={`${inflationRate}%`} value={inflationHistory[y]??''} onFocus={e=>e.target.select()} onChange={e=>setInflationHistory(prev=>{const next={...prev};if(typed(e)==='')delete next[y];else next[y]=typed(e);return next;})} style={{padding:'6px 8px',fontSize:12}}/>
</div>
))}
</div>
</div>
)}
</div>
<div style={{display:"flex",gap:12,marginTop:8,flexWrap:"wrap"}}>
<div style={{background:C.bg,borderRadius:8,padding:"6px 12px"}}><div style={{fontSize:9,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:2}}>All time</div><Mono color={changeAll>=0?C.green:C.red} size={12}>{changeAll>=0?"+":"−"}{fmt(Math.abs(changeAll))}</Mono></div>
<div style={{background:C.bg,borderRadius:8,padding:"6px 12px"}}><div style={{fontSize:9,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:2}}>%</div><Mono color={pctAll>=0?C.green:C.red} size={12}>{pctAll>=0?"+":""}{fmtN(pctAll)}%</Mono></div>
{snapPrev&&<div style={{background:C.bg,borderRadius:8,padding:"6px 12px"}}><div style={{fontSize:9,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:2}}>Since last</div><Mono color={changeLast>=0?C.green:C.red} size={12}>{changeLast>=0?"+":"−"}{fmt(Math.abs(changeLast))}</Mono></div>}
{snapPrev&&<div style={{background:C.bg,borderRadius:8,padding:"6px 12px"}}><div style={{fontSize:9,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:2}}>%</div><Mono color={pctLast>=0?C.green:C.red} size={12}>{pctLast>=0?"+":""}{fmtN(pctLast)}%</Mono></div>}
</div>
<div style={{marginTop:14}}>
<div onClick={()=>setShowAllSnapshots(v=>!v)} style={{display:'flex',alignItems:'center',gap:6,cursor:'pointer',marginBottom:showAllSnapshots?8:0}}>
<span style={{fontSize:11,color:C.t4}}>All snapshots</span>
<span style={{color:C.t4,fontSize:10,display:'inline-block',transform:showAllSnapshots?'rotate(180deg)':'rotate(0deg)',transition:'transform .2s'}}>▾</span>
</div>
{showAllSnapshots&&(
<div style={{maxHeight:160,overflowY:'auto'}}>
{[...snapshots].reverse().map((s,i)=>(
<div key={s.id||i} style={{display:'grid',gridTemplateColumns:'1fr 90px 20px',alignItems:'center',gap:10,padding:'6px 0',borderBottom:`1px solid ${C.border}`}}>
<div style={{display:'flex',alignItems:'center',gap:6,minWidth:0}}>
<span style={{fontSize:11,color:C.t3}}>{s.date}</span>
{s.auto&&<span style={{fontSize:9,color:C.t5,background:C.border,borderRadius:4,padding:'1px 5px',flexShrink:0}}>auto</span>}
</div>
<div style={{textAlign:'right'}}>
<Mono color={s.netWorth>=0?C.green:C.red} size={12}>{s.netWorth>=0?'':'-'}{fmt(Math.abs(s.netWorth))}</Mono>
</div>
<button onClick={()=>{if(window.confirm(`Delete the snapshot from ${s.date}? This can't be undone.`)){if(s.date.slice(0,7)===todayStr.slice(0,7))setSnapshotSkipMonth(todayStr.slice(0,7));setSnapshots(prev=>prev.filter(x=>(x.id||x.date)!==(s.id||s.date)));}}} style={{background:'none',border:'none',color:C.t5,cursor:'pointer',fontSize:14,justifySelf:'end'}}>×</button>
</div>
))}
</div>
)}
</div>
</>}
</div>
<div className="card" style={{marginTop:-12}}>
<div onClick={()=>setShowRetirement(v=>!v)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer'}}>
<div>
<div style={{fontSize:13,fontWeight:700,color:C.t1}}>{!plan.ready?'Freedom date':plan.result.reached?`Freedom date: ${plan.freedomYear} · age ${fmtN(plan.result.age)}`:'Freedom date: not reached at current rate'}</div>
<div style={{fontSize:11,color:C.t4,marginTop:2}}>{plan.ready?`When accessible investments can fund life without work · today's dollars`:'Enter your age in the assumptions to see your Freedom date'}</div>
{plan.p.spend>0&&(()=>{const payNow=plan.p.accessible0*plan.p.wr;return(
<div style={{fontSize:11,color:C.t3,marginTop:6,lineHeight:1.5}}>Your accessible money could pay <span style={{color:C.t1,fontWeight:600}}>{fmtS(payNow)}/yr</span> today ({fmtN(payNow/plan.p.spend*100)}% of lifelong spending)</div>);})()}
{plan.ready&&plan.result.reached&&<div style={{fontSize:11,color:C.t3,lineHeight:1.5}}>At your Freedom date: <span style={{color:C.green,fontWeight:600}}>{fmtS(plan.result.accessible*plan.p.wr)}/yr</span> from accessible money</div>}
</div>
<span style={{color:C.t4,fontSize:16,display:'inline-block',transform:showRetirement?'rotate(180deg)':'rotate(0deg)',transition:'transform .2s'}}>▾</span>
</div>
{showRetirement&&(()=>{
const fiLbl={fontSize:10,color:C.t3,display:'block',marginBottom:4};
const fiIn={padding:'6px 10px',fontSize:13};
const res=plan.result;const sp=plan.spending;const P=plan.p;
const atFreedom=res&&res.reached?res.req:null;
const ksAt65=plan.ready?plan.ksAtSuper:0;
const names=sp.billFunds||[];const billNote=names.length?`${names.length>1?`${names.slice(0,-1).join(', ')} and ${names[names.length-1]}`:names[0]} use${names.length>1?'':'s'} their yearly cost`.replace('uses their','uses its'):null;
const post65=P.wr>0?Math.max(0,P.spend-P.nzSuper-P.other)/P.wr:0;
const bridgeYears=res&&res.reached?Math.max(0,P.superAge-res.age):null;
const sooner=res&&res.reached&&plan.sens.reached?res.years-plan.sens.years:null;
const rows=[
{k:'Lifelong spending',v:`${fmtS(P.spend)}/yr`,note:[sp.source==='transactions'?`Based on ${sp.days} days of data`:'From your budget entries',billNote,sp.excluded>0?`Excludes ${fmtS(sp.excluded)}/yr that ends before FI (${plan.endingCategories.join(', ')})`:null].filter(Boolean).join(' · ')},
...(P.customTarget>0?[{k:'Custom target',v:fmtS(P.customTarget),note:'Overrides the calculated requirement'}]:[]),
{k:atFreedom?'Accessible needed at Freedom date':'Accessible needed today',v:fmtS(atFreedom?atFreedom.need:(plan.needNow||0)),note:[atFreedom?`You'd have ${fmtS(res.accessible)} then`:null,plan.clearMortgage&&mortgagePortions.length?`Includes clearing the mortgage left then (${fmtS(P.mortgageAt(atFreedom?res.years:0))})`:null].filter(Boolean).join(' · ')||null},
{k:'Accessible now',v:fmtS(accessibleNow),note:`+${fmtS(plan.contrib.annual)}/yr ${plan.contrib.source==='override'?'(your override)':plan.contrib.source==='transactions'?`(Investments${plan.contrib.withdrawn>0?' less withdrawals':''}, last ${plan.contrib.days} days)`:'(budget entries)'}`},
{k:'KiwiSaver at 65',v:`${fmtS(ksAt65)} vs ${fmtS(post65)}`,note:plan.ksAnnual>0?`Now ${fmtS(kiwisaverNow)} +${fmtS(plan.ksAnnual)}/yr until ${res&&res.reached&&res.age<P.superAge?'the Freedom date':P.superAge} · ${fmtS(post65)} is the pot needed after ${P.superAge}`:`Now ${fmtS(kiwisaverNow)} · no contributions set — add your KiwiSaver details below`,warn:plan.ksAnnual<=0},
...(bridgeYears!=null?[{k:'Bridge years',v:`${fmtN(bridgeYears)} yrs`,note:bridgeYears>0?`Accessible money alone covers age ${fmtN(res.age)} to ${P.superAge}`:'Freedom date is after NZ Super age'}]:[]),
{k:'Real return used',v:`${(plan.r*100).toFixed(2)}%`,note:`(1 + ${fmtN(plan.nominalPct)}% − ${plan.feePct.toFixed(2)}% fees − ${fmtN(plan.taxDragPct)}% tax) ÷ (1 + ${fmtN(plan.inflationPct)}%) − 1`},
];
// projection chart
const path=res?res.path:[];
const CW=360,CH=150,CL=44,CR=8,CT=14,CB=22;
const cMax=Math.max(1,...path.map(d=>Math.max(d.accessible+d.ks,d.need)));
const cx=i=>CL+(path.length>1?i/(path.length-1):0)*(CW-CL-CR);
const cy=v=>CT+(1-Math.min(v,cMax)/cMax)*(CH-CT-CB);
const line=f=>path.map((d,i)=>`${i?'L':'M'}${cx(i).toFixed(1)},${cy(f(d)).toFixed(1)}`).join(' ');
const area=(f,g)=>`${line(f)} ${path.map((d,i)=>`L${cx(path.length-1-i).toFixed(1)},${cy(g(path[path.length-1-i])).toFixed(1)}`).join(' ')} Z`;
const crossI=res&&res.reached?path.findIndex(d=>d.i===res.years):-1;
return(
<div style={{borderTop:`1px solid ${C.border}`,marginTop:14,paddingTop:14}}>
{plan.ready&&<>
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:'4px 14px',marginBottom:14}}>
{rows.map(r=>(
<div key={r.k} style={{padding:'9px 0',borderBottom:`1px solid ${C.border}`}}>
<div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:8}}><span style={{fontSize:12,color:C.t2}}>{r.k}</span><Mono color={C.t1} size={13}>{r.v}</Mono></div>
{r.note&&<div style={{fontSize:10,color:r.warn?C.amber:C.t4,marginTop:3,lineHeight:1.45}}>{r.note}</div>}
</div>
))}
<div style={{padding:'9px 0',fontSize:11,color:sooner>0?C.green:C.t3}}>{sooner!=null?(sooner>0?`+$100/fortnight → ${sooner} year${sooner===1?'':'s'} sooner`:'+$100/fortnight → no change to the year'):plan.sens.reached?`+$100/fortnight → reached at age ${fmtN(plan.sens.age)}`:'+$100/fortnight → still not reached by 100'}</div>
</div>
{path.length>1&&<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:'10px 8px 6px',marginBottom:14}}>
<svg width="100%" viewBox={`0 0 ${CW} ${CH}`} style={{display:'block'}}>
{[0,.5,1].map(f=><text key={f} x={CL-4} y={cy(cMax*f)+3} fill={C.t5} fontSize={8} textAnchor="end">{fmtS(cMax*f)}</text>)}
<text x={CW-CR} y={9} fill={C.t5} fontSize={8} textAnchor="end">Today's dollars</text>
<path d={area(d=>d.accessible+d.ks,d=>d.accessible)} fill={C.cyan} opacity={.25}/>
<path d={area(d=>d.accessible,()=>0)} fill={C.green} opacity={.22}/>
<path d={line(d=>d.accessible)} fill="none" stroke={C.green} strokeWidth={1.75}/>
<path d={line(d=>d.need)} fill="none" stroke={C.amber} strokeWidth={1.5} strokeDasharray="4 3"/>
{crossI>=0&&<g><line x1={cx(crossI)} y1={CT} x2={cx(crossI)} y2={CH-CB} stroke={C.green} strokeDasharray="2 3" opacity={.7}/><circle cx={cx(crossI)} cy={cy(path[crossI].accessible)} r={3.5} fill={C.green} stroke={C.bg} strokeWidth={1.5}/><text x={cx(crossI)+(cx(crossI)>CW*.7?-4:4)} y={CT+8} fill={C.green} fontSize={9} fontWeight={700} textAnchor={cx(crossI)>CW*.7?'end':'start'}>{plan.freedomYear} · age {fmtN(res.age)}</text></g>}
<text x={cx(0)} y={CH-6} fill={C.t5} fontSize={8} textAnchor="start">{thisYearNum}</text>
<text x={cx(path.length-1)} y={CH-6} fill={C.t5} fontSize={8} textAnchor="end">{thisYearNum+path[path.length-1].i}</text>
</svg>
<div style={{display:'flex',gap:12,flexWrap:'wrap',fontSize:10,color:C.t3,padding:'4px 6px 0'}}>
<span style={{display:'flex',alignItems:'center',gap:4}}><span style={{width:10,height:10,background:C.green,opacity:.5,borderRadius:2}}/>Accessible</span>
<span style={{display:'flex',alignItems:'center',gap:4}}><span style={{width:10,height:10,background:C.cyan,opacity:.4,borderRadius:2}}/>KiwiSaver</span>
<span style={{display:'flex',alignItems:'center',gap:4}}><span style={{width:14,height:0,borderTop:`2px dashed ${C.amber}`}}/>Accessible needed</span>
</div>
</div>}
</>}
<div style={{marginBottom:14}}>
<div onClick={()=>setShowAssumptions(v=>!v)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer',padding:'8px 12px',background:C.bg,border:`1px solid ${C.border}`,borderRadius:showAssumptions||!plan.ready?'10px 10px 0 0':'10px'}}>
<div style={{display:'flex',alignItems:'center',gap:8}}><span style={{fontSize:11,color:C.t3,fontWeight:600}}>Assumptions</span><span style={{fontSize:10,color:C.t5}}>Real {(plan.r*100).toFixed(2)}% · withdraw {fmtN(withdrawalRate*100)}%</span></div>
<span style={{color:C.t4,fontSize:13,display:'inline-block',transform:showAssumptions||!plan.ready?'rotate(180deg)':'rotate(0deg)',transition:'transform .2s'}}>▾</span>
</div>
{(showAssumptions||!plan.ready)&&(
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderTop:'none',borderRadius:'0 0 10px 10px',padding:'12px 14px'}}>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10,marginBottom:10}}>
<div><label style={fiLbl}>Current age</label><input className="fi" type="text" inputMode="decimal" placeholder="e.g. 32" value={freedomMapCfg.currentAge??''} onFocus={e=>e.target.select()} onChange={e=>setFreedomMapCfg(c=>({...c,currentAge:typed(e)}))} style={fiIn}/></div>
<div><label style={fiLbl}>NZ Super age</label><input className="fi" type="text" inputMode="decimal" placeholder="65" value={freedomMapCfg.superAge??'65'} onFocus={e=>e.target.select()} onChange={e=>setFreedomMapCfg(c=>({...c,superAge:typed(e)}))} style={fiIn}/></div>
<div><label style={fiLbl}>Coast FI age</label><input className="fi" type="text" inputMode="decimal" placeholder="e.g. 60" value={freedomMapCfg.targetAge??''} onFocus={e=>e.target.select()} onChange={e=>setFreedomMapCfg(c=>({...c,targetAge:typed(e)}))} style={fiIn}/></div>
</div>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:4}}>
<div><label style={fiLbl}>NZ Super ($/yr, after tax)</label><input className="fi" type="text" inputMode="decimal" placeholder="e.g. 26000" value={retirementCfg.nzSuperAnnual??''} onFocus={e=>e.target.select()} onChange={e=>setRet('nzSuperAnnual',typed(e))} style={fiIn}/></div>
<div><label style={fiLbl}>Other retirement income ($/yr)</label><input className="fi" type="text" inputMode="decimal" placeholder="0" value={retirementCfg.otherRetirementIncome??''} onFocus={e=>e.target.select()} onChange={e=>setRet('otherRetirementIncome',typed(e))} style={fiIn}/></div>
</div>
<div style={{fontSize:10,color:C.t5,marginBottom:10}}>In today's dollars. Other income is anything that continues, e.g. board or rent.</div>
<label style={fiLbl}>Withdrawal rate</label>
<div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{[0.03,0.035,0.04,0.045].map(r=><button key={r} onClick={()=>setWithdrawalRate(r)} className={`rb ${Math.abs(withdrawalRate-r)<1e-9?'on':''}`}>{fmtN(r*100)}%</button>)}</div>
<div style={{fontSize:10,color:C.t5,margin:'4px 0 10px'}}>3.5% suits retirements of 40+ years; 4% is based on 30.</div>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:4}}>
<div><label style={fiLbl}>Nominal return (%)</label><input className="fi" type="text" inputMode="decimal" value={nominalReturn} onFocus={e=>e.target.select()} onChange={e=>setNominalReturn(typed(e))} style={fiIn}/></div>
<div><label style={fiLbl}>Inflation (%)</label><input className="fi" type="text" inputMode="decimal" value={inflationRate} onFocus={e=>e.target.select()} onChange={e=>setInflationRate(typed(e))} style={fiIn}/></div>
<div><label style={fiLbl}>Tax drag (%)</label><input className="fi" type="text" inputMode="decimal" placeholder="1.4" value={retirementCfg.taxDragPct??'1.4'} onFocus={e=>e.target.select()} onChange={e=>setRet('taxDragPct',typed(e))} style={fiIn}/></div>
<div><label style={fiLbl}>Fees (weighted OCF)</label><div style={{background:C.card,border:`1px solid ${C.t5}`,borderRadius:10,padding:'6px 10px'}}><Mono color={C.t2} size={13}>{plan.feePct.toFixed(2)}%</Mono></div></div>
</div>
<div style={{fontSize:10,color:C.t5,marginBottom:10,lineHeight:1.5}}>Tax drag: PIE/FIF tax, roughly your PIR × 5% on foreign shares. Fees come from the fund fees on your Freedom Fund assets (0 if none entered).</div>
<div style={{marginBottom:10}}><label style={fiLbl}>Accessible contributions ($/yr, optional)</label><input className="fi" type="text" inputMode="decimal" placeholder={`${Math.round(plan.contrib.source==='override'?accessibleContribution(syncedTransactions,entries,'').annual:plan.contrib.annual)} (detected)`} value={retirementCfg.accessibleContributionOverride??''} onFocus={e=>e.target.select()} onChange={e=>setRet('accessibleContributionOverride',typed(e))} style={fiIn}/></div>
<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}}>
<div><div style={{fontSize:11,color:C.t3}}>Clear the mortgage at FI</div><div style={{fontSize:10,color:C.t5}}>Adds the balance left at the Freedom date to what you need</div></div>
<button onClick={()=>setRet('mortgageAtFI',plan.clearMortgage?'ignore':'clear')} className={`rb ${plan.clearMortgage?'on':''}`}>{plan.clearMortgage?'On':'Off'}</button>
</div>
<label style={fiLbl}>Costs that end before FI (excluded from lifelong spending)</label>
<div style={{display:'flex',gap:6,flexWrap:'wrap',marginBottom:10}}>{EXPENSE_CATS.filter(c=>!SAVINGS_CATS.has(c)).map(c=>{const on=plan.endingCategories.includes(c);return <button key={c} onClick={()=>setRet('endingCategories',on?plan.endingCategories.filter(x=>x!==c):[...plan.endingCategories,c])} className={`rb ${on?'on':''}`} style={{fontSize:10,padding:'4px 8px'}}>{c}</button>;})}</div>
<div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
<div style={{fontSize:11,color:C.t3}}>Custom accessible target</div>
<button onClick={()=>{setUseCustomTarget(v=>!v);if(useCustomTarget)setCustomTarget('');}} className={`rb ${useCustomTarget?'on':''}`}>{useCustomTarget?'On':'Off'}</button>
</div>
{useCustomTarget&&<div style={{marginTop:8}}><input className="fi" type="text" inputMode="decimal" placeholder="e.g. 1500000" value={customTarget} onFocus={e=>e.target.select()} onChange={e=>setCustomTarget(typed(e))} style={fiIn}/></div>}
</div>
)}
</div>
{plan.ready&&<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:'12px 14px'}}>
<div style={{fontSize:10,color:C.t3,textTransform:'uppercase',letterSpacing:'.06em',marginBottom:8}}>Coast FI</div>
{!plan.coast?(
<div style={{fontSize:11,color:C.t5,fontStyle:'italic'}}>Enter a Coast FI age above your current age in the assumptions.</div>
):(<>
<div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:6}}>
<div style={{fontSize:11,color:C.t3}}>Coast number for age {fmtN(plan.coast.targetAge)}</div>
<Mono color={plan.coast.reached?C.green:C.amber} size={16}>{fmtS(plan.coast.coastNumber)}</Mono>
</div>
<div style={{height:8,background:C.border,borderRadius:4,overflow:'hidden',marginBottom:8}}>
<div style={{height:'100%',width:`${plan.coast.pct}%`,background:plan.coast.reached?C.green:`linear-gradient(90deg,${C.green},${C.amber})`,borderRadius:4,transition:'width .6s ease'}}/>
</div>
<div style={{fontSize:11,color:plan.coast.reached?C.green:C.t4,fontWeight:plan.coast.reached?700:400,lineHeight:1.5}}>
{plan.coast.reached
?`Reached. With no more contributions at all (KiwiSaver included), your accessible money should meet the ${fmtS(plan.coast.needAtTarget)} needed at age ${fmtN(plan.coast.targetAge)}.`
:`${fmtN(plan.coast.pct)}% there — ${fmtS(plan.coast.gap)} more accessible today and compounding alone would get you to age ${fmtN(plan.coast.targetAge)} with nothing more invested.`}
</div>
</>)}
</div>}
</div>
);
})()}
</div>
<StressTestCard plan={plan} emergencyFund={emergencyFundTotal} portions={mortgagePortions} loanCfg={mortgageLoanCfg} transactions={syncedTransactions} entries={entries}/>
<AllocationCard assets={assets} updateAsset={updateAsset} retirementCfg={retirementCfg} setRetirementCfg={setRetirementCfg}/>
<div className="card" style={{marginTop:-12}}>
<div onClick={()=>setShowKiwiSaver(v=>!v)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer'}}>
<div>
<div style={{fontSize:13,fontWeight:700,color:C.t1}}>KiwiSaver</div>
<div style={{fontSize:11,color:C.t4,marginTop:2}}>{kiwisaverCfg.enabled?`${fmt(ksPP.total)} per pay · counts toward Freedom Rate`:'Off · add contributions to your Freedom Rate'}</div>
</div>
<span style={{color:C.t4,fontSize:16,display:'inline-block',transform:showKiwiSaver?'rotate(180deg)':'rotate(0deg)',transition:'transform .2s'}}>▾</span>
</div>
{showKiwiSaver&&<div style={{borderTop:`1px solid ${C.border}`,marginTop:14,paddingTop:14}}>
<label style={{display:'flex',alignItems:'center',gap:8,fontSize:12,color:C.t2,marginBottom:12,cursor:'pointer'}}><input type="checkbox" checked={!!kiwisaverCfg.enabled} onChange={e=>setKs('enabled',e.target.checked)}/>Include KiwiSaver contributions</label>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:10}}>
<div><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>Gross pay per pay ($)</label><input className="fi" type="text" inputMode="decimal" placeholder="e.g. 3000" value={kiwisaverCfg.grossPerPay??''} onFocus={e=>e.target.select()} onChange={e=>setKs('grossPerPay',typed(e))} style={{padding:'8px 10px'}}/></div>
<div><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>Pay frequency</label><select className="fi" value={kiwisaverCfg.payFrequency||'fortnightly'} onChange={e=>setKs('payFrequency',e.target.value)} style={{padding:'8px 10px'}}><option value="weekly">Weekly</option><option value="fortnightly">Fortnightly</option><option value="monthly">Monthly</option></select></div>
<div><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>Your contribution (%)</label><input className="fi" type="text" inputMode="decimal" value={kiwisaverCfg.employeePct??''} onFocus={e=>e.target.select()} onChange={e=>setKs('employeePct',typed(e))} style={{padding:'8px 10px'}}/></div>
<div><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>Employer contribution (%)</label><input className="fi" type="text" inputMode="decimal" value={kiwisaverCfg.employerPct??''} onFocus={e=>e.target.select()} onChange={e=>setKs('employerPct',typed(e))} style={{padding:'8px 10px'}}/></div>
<div><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>ESCT rate (%)</label><select className="fi" value={String(kiwisaverCfg.esctPct??'30')} onChange={e=>setKs('esctPct',e.target.value)} style={{padding:'8px 10px'}}>{['10.5','17.5','30','33','39'].map(r=><option key={r} value={r}>{r}%</option>)}</select></div>
<label style={{display:'flex',alignItems:'flex-end',gap:8,fontSize:12,color:C.t2,paddingBottom:10,cursor:'pointer'}}><input type="checkbox" checked={!!kiwisaverCfg.govtContribution} onChange={e=>setKs('govtContribution',e.target.checked)}/>Government contribution</label>
</div>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
{[{l:'You',v:ksPP.employee,c:C.t2},{l:'Employer (after ESCT)',v:ksPP.employer,c:C.t2},{l:'Government',v:ksPP.govt,c:C.t2},{l:'Total per pay',v:ksPP.total,c:C.purple}].map(x=>(
<div key={x.l} style={{background:C.bg,borderRadius:8,padding:'8px 10px'}}><div style={{fontSize:10,color:C.t3,marginBottom:3}}>{x.l}</div><Mono color={x.c} size={13}>{fmt(x.v)}</Mono></div>
))}
</div>
<div style={{fontSize:10,color:C.t4,marginTop:8,lineHeight:1.5}}>Government contribution is the annual maximum ({fmt(KS_GOVT_ANNUAL_MAX)}) spread across your pays. In Actuals mode, each Salary payment adds one pay's contributions.</div>
</div>}
</div>
<div className="card" style={{marginTop:-12}}>
<div style={{fontSize:13,fontWeight:700,color:C.t1}}>Freedom Map</div>
<div style={{fontSize:11,color:C.t4,marginTop:2,marginBottom:16}}>The order that builds financial security</div>
<div className="no-scrollbar" style={{display:'flex',alignItems:'flex-start',marginBottom:16,overflowX:'auto',WebkitOverflowScrolling:'touch'}}>
{freedomStages.map((s,i)=>(
<div key={s.key} style={{width:64,flexShrink:0,display:'flex',flexDirection:'column',alignItems:'center',position:'relative'}}>
{i>0&&<div style={{position:'absolute',left:'-50%',top:9,width:'100%',height:2,background:(currentStageIdx===-1||i<=currentStageIdx)?C.green:C.border,zIndex:0}}/>}
<div style={{width:20,height:20,borderRadius:10,flexShrink:0,zIndex:1,display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:700,background:s.done?C.green:i===currentStageIdx?C.card:C.bg,border:`1px solid ${s.done?C.green:i===currentStageIdx?C.amber:C.t5}`,color:s.done?C.bg:C.t4,boxShadow:`0 0 0 3px ${C.card}`}}>{s.done?'✓':!s.done&&i===currentStageIdx&&<span style={{width:6,height:6,borderRadius:3,background:C.amber,display:'inline-block'}}/>}</div>
<div style={{fontSize:9,marginTop:5,color:s.done?C.green:i===currentStageIdx?C.amber:C.t5,fontWeight:s.done||i===currentStageIdx?700:400,textAlign:'center',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',maxWidth:60}}>{s.label}</div>
</div>
))}
</div>
<div onClick={()=>setShowFreedomMapDetails(v=>!v)} style={{display:'flex',alignItems:'center',gap:6,cursor:'pointer',marginBottom:showFreedomMapDetails?12:0}}>
<span style={{fontSize:11,color:C.t4,fontWeight:600}}>Details</span>
<span style={{color:C.t4,fontSize:10,display:'inline-block',transform:showFreedomMapDetails?'rotate(180deg)':'rotate(0deg)',transition:'transform .2s'}}>▾</span>
</div>
{showFreedomMapDetails&&(
<>
{freedomStages.map((s,i)=>(
<div key={s.key} style={{display:'flex',gap:8,alignItems:'flex-start',padding:'7px 10px',background:i===currentStageIdx?'rgba(251,191,36,.06)':'transparent',border:`1px solid ${i===currentStageIdx?'rgba(251,191,36,.25)':'transparent'}`,borderRadius:8,marginBottom:3}}>
<span style={{fontSize:11,color:s.done?C.green:C.t5,flexShrink:0,width:12}}>{s.done?'✓':'○'}</span>
<div style={{flex:1,minWidth:0}}>
<div style={{fontSize:11,fontWeight:600,color:s.done?C.t2:i===currentStageIdx?C.amber:C.t4}}>{s.label}</div>
<div style={{fontSize:10,color:C.t5,marginTop:1,lineHeight:1.4}}>{s.detail}</div>
</div>
</div>
))}
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:8,marginTop:12,paddingTop:12,borderTop:`1px solid ${C.border}`}}>
<div><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>Starter buffer ($)</label><input className="fi" type="text" inputMode="decimal" value={freedomMapCfg.starterBuffer} onFocus={e=>e.target.select()} onChange={e=>setFreedomMapCfg(c=>({...c,starterBuffer:typed(e)}))} style={{padding:'6px 10px',fontSize:13}}/></div>
<div><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>Full buffer (months)</label><input className="fi" type="text" inputMode="decimal" value={freedomMapCfg.bufferMonths} onFocus={e=>e.target.select()} onChange={e=>setFreedomMapCfg(c=>({...c,bufferMonths:typed(e)}))} style={{padding:'6px 10px',fontSize:13}}/></div>
<div><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>Debt alert (%)</label><input className="fi" type="text" inputMode="decimal" value={freedomMapCfg.debtThreshold??6} onFocus={e=>e.target.select()} onChange={e=>setFreedomMapCfg(c=>({...c,debtThreshold:typed(e)}))} style={{padding:'6px 10px',fontSize:13}}/></div>
</div>
{emergencyFundTotal===0&&<div style={{fontSize:10,color:C.amber,marginTop:8,fontStyle:'italic'}}>Tick "This is my emergency fund" on an asset in edit mode so the buffer stages can track it.</div>}
<div style={{marginTop:12,paddingTop:12,borderTop:`1px solid ${C.border}`}}>
<div onClick={()=>setShowMilestonesSection(v=>!v)} style={{display:'flex',alignItems:'center',gap:6,cursor:'pointer',marginBottom:showMilestonesSection?10:0}}>
<span style={{fontSize:12,fontWeight:700,color:C.t2}}>Investment Milestones</span>
<span style={{color:C.t4,fontSize:10,display:'inline-block',transform:showMilestonesSection?'rotate(180deg)':'rotate(0deg)',transition:'transform .2s'}}>▾</span>
</div>
{showMilestonesSection&&(
<>
<div style={{display:'flex',justifyContent:'flex-end',marginBottom:10}}>
<button onClick={()=>setShowAddMilestone(v=>!v)} className={`rb ${showAddMilestone?'on':''}`}>+ Add</button>
</div>
{showAddMilestone&&(
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:10,padding:12,marginBottom:10}}>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:8}}>
<div><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>Target amount ($)</label><input className="fi" type="text" inputMode="decimal" value={newMilestone.amount} onFocus={e=>e.target.select()} onChange={e=>setNewMilestone(m=>({...m,amount:typed(e)}))} style={{padding:'7px 10px',fontSize:13}}/></div>
<div><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>Label (optional)</label><input className="fi" placeholder={newMilestone.amount?fmtS(Number(newMilestone.amount)||0):'e.g. House deposit'} value={newMilestone.label} onChange={e=>setNewMilestone(m=>({...m,label:e.target.value}))} style={{padding:'7px 10px',fontSize:13}}/></div>
</div>
<GradBtn onClick={()=>{if(!Number(newMilestone.amount))return;setInvestmentMilestones(prev=>[...prev,{id:Date.now(),amount:Number(newMilestone.amount),label:newMilestone.label.trim()}]);setNewMilestone({amount:'',label:''});setShowAddMilestone(false);}}>Add Milestone</GradBtn>
</div>
)}
{sortedMilestones.length===0&&!showAddMilestone&&<div style={{fontSize:11,color:C.t5,fontStyle:'italic'}}>No milestones yet — add a target like $10,000 invested to track progress between Invest and Financial Freedom.</div>}
{sortedMilestones.map(m=>(
<div key={m.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',background:C.bg,border:`1px solid ${C.border}`,borderRadius:8,padding:'7px 10px',marginBottom:6}}>
<div><Mono color={freedomFundTotal>=(Number(m.amount)||0)?C.green:C.t2} size={12}>{fmtS(Number(m.amount)||0)}</Mono>{m.label&&<span style={{fontSize:11,color:C.t4,marginLeft:8}}>{m.label}</span>}</div>
<button onClick={()=>setInvestmentMilestones(prev=>prev.filter(x=>x.id!==m.id))} style={{background:'none',border:'none',color:C.t4,cursor:'pointer',fontSize:16}}>×</button>
</div>
))}
</>
)}
</div>
</>
)}
</div>
<div className="card" style={{marginTop:-12}}>
<div style={{fontSize:13,fontWeight:700,color:C.t1}}>Investment Fees</div>
<div style={{fontSize:11,color:C.t4,marginTop:2,marginBottom:14}}>Fees compound against you the same way returns compound for you</div>
{!feeStats.hasData?(
<div style={{fontSize:11,color:C.t5,fontStyle:'italic'}}>{feeStats.ffCount===0?'Tag assets as Freedom Fund in edit mode, then add each fund\'s fee to track this.':'Add a fee % to your Freedom Fund assets in edit mode to see this.'}</div>
):(<>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:10}}>
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:8,padding:'8px 10px'}}>
<div style={{fontSize:9,color:C.t3,textTransform:'uppercase',letterSpacing:'.06em',marginBottom:3}}>Weighted avg fee</div>
<Mono color={feeStats.weighted<=0.2?C.green:feeStats.weighted<=0.3?C.amber:C.red} size={16}>{feeStats.weighted.toFixed(2)}%</Mono>
<div style={{fontSize:10,color:C.t4,marginTop:2}}>{feeStats.weighted<=0.2?'Excellent':feeStats.weighted<=0.3?'Good':'Worth reviewing'}</div>
</div>
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:8,padding:'8px 10px'}}>
<div style={{fontSize:9,color:C.t3,textTransform:'uppercase',letterSpacing:'.06em',marginBottom:3}}>Costing you</div>
<Mono color={C.t2} size={16}>{fmtS(feeStats.annualCost)}</Mono>
<div style={{fontSize:10,color:C.t4,marginTop:2}}>per year, on {fmtS(feeStats.base)}</div>
</div>
</div>
{feeStats.drag>0&&(
<div style={{background:'rgba(251,113,133,.06)',border:`1px solid rgba(251,113,133,.2)`,borderRadius:8,padding:'10px 12px',marginBottom:8}}>
<div style={{fontSize:11,color:C.t2,lineHeight:1.5}}>Versus a {feeStats.bench.toFixed(2)}% fund, these fees would cost you about <Mono color={C.red} size={12}>{fmtS(feeStats.drag)}</Mono> over {feeStats.years} years on your current balance alone — before counting anything you add from here.</div>
</div>
)}
{feeStats.untagged>0&&<div style={{fontSize:10,color:C.amber,fontStyle:'italic'}}>{feeStats.untagged} Freedom Fund asset{feeStats.untagged>1?'s have':' has'} no fee recorded, so {feeStats.untagged>1?'they\'re':'it\'s'} excluded from the average.</div>}
<div style={{fontSize:10,color:C.t5,marginTop:8,fontStyle:'italic'}}>Under 0.30% is good, under 0.20% is ideal. Most broad global index funds sit around 0.14–0.23%.</div>
</>)}
</div>
</div>
);
}

// ── GOALS ─────────────────────────────────────────────────────
function GoalForm({value,onChange,onSubmit,onCancel,submitLabel,fundEntries,pWord,akahuBalances,autoTargetFor}){
return(
<div style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:14,marginBottom:16}}>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Goal name</label><input className="fi" placeholder="e.g. Holiday Fund" value={value.name} onChange={e=>onChange(d=>({...d,name:e.target.value}))} style={{padding:"8px 12px"}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Target ($)</label><input className="fi" type="text" inputMode="decimal" value={value.target===0?"":value.target} onFocus={e=>e.target.select()} onChange={e=>onChange(d=>({...d,target:typed(e)}))} style={{padding:"8px 12px",opacity:value.autoTarget?.4:1}} disabled={value.autoTarget}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Already saved ($)</label><input className="fi" type="text" inputMode="decimal" value={value.saved===0?"":value.saved} onFocus={e=>e.target.select()} onChange={e=>onChange(d=>({...d,saved:typed(e)}))} style={{padding:"8px 12px"}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Emoji</label><input className="fi" value={value.emoji} onChange={e=>onChange(d=>({...d,emoji:e.target.value}))} style={{padding:"6px 12px"}}/></div>
</div>
<div style={{gridColumn:'1/-1',marginTop:2}}>
<div onClick={()=>onChange(d=>({...d,autoTarget:!d.autoTarget,autoTargetPeriod:d.autoTargetPeriod||'monthly',autoTargetCount:d.autoTargetCount||3}))} style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer',padding:'6px 0'}}>
<div style={{width:16,height:16,borderRadius:4,border:`1px solid ${value.autoTarget?C.green:C.t5}`,background:value.autoTarget?'rgba(110,231,183,.15)':'none',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:11,color:C.green}}>{value.autoTarget?'✓':''}</div>
<span style={{fontSize:11,color:C.t3}}>Calculate target from my spending</span>
</div>
{value.autoTarget&&(
<div style={{marginTop:6}}>
<div style={{display:'flex',gap:8,alignItems:'center'}}>
<input className="fi" type="text" inputMode="decimal" value={value.autoTargetCount??3} onFocus={e=>e.target.select()} onChange={e=>onChange(d=>({...d,autoTargetCount:typed(e)}))} style={{padding:'8px 12px',width:70,flexShrink:0}}/>
<span style={{fontSize:12,color:C.t3}}>months of spending</span>
</div>
<div style={{fontSize:10,color:C.green,marginTop:5}}>Target: {fmt(autoTargetFor('monthly',value.autoTargetCount??3))}</div>
<div style={{fontSize:10,color:C.t5,marginTop:3,fontStyle:'italic'}}>Based on your recurring expense entries, excluding savings and investments. Updates automatically as your expenses change, and overrides the target above.</div>
</div>
)}
</div>
<div style={{marginBottom:12}}><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Link to entry</label><select className="fi" value={value.linkedEntryId||""} onChange={e=>onChange(d=>({...d,linkedEntryId:e.target.value}))} style={{padding:"8px 12px"}}><option value="">— not linked —</option>{fundEntries.map(e=><option key={e.id} value={e.id}>{e.label} ({e.category})</option>)}</select></div>
{AKAHU_ENABLED&&<div style={{marginBottom:12}}>
<label style={{fontSize:11,color:C.t3,display:'block',marginBottom:4}}>Link to Akahu account (auto-updates saved amount)</label>
<select className="fi" value={value.akahuAccountId||''} onChange={e=>onChange(d=>({...d,akahuAccountId:e.target.value}))} style={{padding:'8px 12px'}}>
<option value=''>— not linked —</option>
{(akahuBalances||[]).filter(a=>a.type!=='LOAN').map(a=>(
<option key={a.id} value={a.id}>{a.name} ({a.connection}) — ${a.balance?.toLocaleString('en-NZ',{minimumFractionDigits:2,maximumFractionDigits:2})}</option>
))}
</select>
</div>}
<div style={{display:"flex",gap:8}}><GradBtn onClick={onSubmit} style={{flex:1,width:"auto"}}>{submitLabel}</GradBtn><Btn onClick={onCancel} style={{padding:"9px 16px"}}>Cancel</Btn></div>
</div>
);
}
function GoalsWidget({entries,displayPeriod,goals,setGoals,akahuBalances=[]}){
const[showAdd,setShowAdd]=useState(false);
const[editingId,setEditingId]=useState(null);
const[editDraft,setEditDraft]=useState(null);
const[draft,setDraft]=useState({name:"",target:1000,saved:0,color:C.purple,emoji:"🎯",linkedEntryId:"",akahuAccountId:""});
const pDays=PERIODS.find(p=>p.key===displayPeriod).days;
const pWord=PWORD[displayPeriod];
const autoTargetFor=(period,count)=>{
const days=PERIODS.find(p=>p.key===period)?.days||30.44;
const spend=entries.filter(e=>e.type==='expense'&&e.recur!=='One-off'&&!SAVINGS_CATS.has(e.category)).reduce((s,e)=>s+periodAmt(e,days),0);
return Math.round(spend*(Number(count)||0));
};
const effTarget=g=>g.autoTarget?autoTargetFor('monthly',g.autoTargetCount||3):(Number(g.target)||0);
const fundEntries=useMemo(()=>entries.filter(e=>e.type==="expense"&&e.recur!=="One-off"&&(e.category==="Savings Goal"||e.category==="Investments"||e.category==="House Maintenance")),[entries]);
const savingsContrib=useMemo(()=>fundEntries.filter(e=>e.category==="Savings Goal").reduce((s,e)=>s+periodAmt(e,pDays),0),[fundEntries,pDays]);
const investContrib=useMemo(()=>fundEntries.filter(e=>e.category==="Investments").reduce((s,e)=>s+periodAmt(e,pDays),0),[fundEntries,pDays]);
const getContrib=g=>{if(!g.linkedEntryId)return null;const e=entries.find(x=>x.id===Number(g.linkedEntryId)||x.id===g.linkedEntryId);return e?periodAmt(e,pDays):null;};
const ttr=g=>{const c=getContrib(g);if(!c||c<=0)return null;const r=Math.max(0,effTarget(g)-g.saved);if(r<=0)return"Reached! 🎉";const p=r/c;return displayPeriod==="weekly"?`~${Math.ceil(p)} weeks`:displayPeriod==="fortnightly"?`~${Math.ceil(p)} fortnights`:displayPeriod==="monthly"?`~${Math.ceil(p)} months`:`~${fmtN(p)} years`;};
return(
<div className="card">
<Row mb={4}><div style={{fontSize:14,fontWeight:700,color:C.t1}}>Savings Goals</div><button onClick={()=>setShowAdd(s=>!s)} className={`rb ${showAdd?"on":""}`}>+ New Goal</button></Row>
<div style={{fontSize:12,color:C.t4,marginBottom:16}}>Contributing <span style={{color:C.green,fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em"}}>{fmt(savingsContrib)}</span> to savings & <span style={{color:C.cyan,fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em"}}>{fmt(investContrib)}</span> to investments per {pWord}</div>
{showAdd&&<GoalForm value={draft} onChange={setDraft} onSubmit={()=>{if(!draft.name)return;setGoals(g=>[...g,{...draft,id:Date.now(),target:Number(draft.target)||0,saved:Number(draft.saved)||0}]);setShowAdd(false);setDraft({name:"",target:1000,saved:0,color:C.purple,emoji:"🎯",linkedEntryId:"",akahuAccountId:""});}} onCancel={()=>setShowAdd(false)} submitLabel="Add Goal" fundEntries={fundEntries} pWord={pWord} akahuBalances={akahuBalances} autoTargetFor={autoTargetFor}/>}
<div style={{display:"flex",flexDirection:"column",gap:14}}>
{goals.map(g=>{
const t=effTarget(g);
const pct=t>0?Math.min(100,(g.saved/t)*100):0;
const remaining=Math.max(0,t-g.saved);
const contrib=getContrib(g);
const ttrLabel=ttr(g);
const linked=g.linkedEntryId?entries.find(e=>e.id===Number(g.linkedEntryId)||e.id===g.linkedEntryId):null;
const linkedBalance=g.akahuAccountId?akahuBalances.find(a=>a.id===g.akahuAccountId):null;
if(editingId===g.id)return <GoalForm key={g.id} value={editDraft} onChange={setEditDraft} onSubmit={()=>{setGoals(gs=>gs.map(x=>x.id===g.id?{...editDraft,id:g.id,target:Number(editDraft.target)||0,saved:Number(editDraft.saved)||0}:x));setEditingId(null);}} onCancel={()=>setEditingId(null)} submitLabel="Save Changes" fundEntries={fundEntries} pWord={pWord} akahuBalances={akahuBalances} autoTargetFor={autoTargetFor}/>;
return(
<div key={g.id} style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:12,padding:"14px 16px"}}>
<Row mb={10}>
<div style={{display:"flex",alignItems:"center",gap:8}}><span style={{fontSize:20}}>{g.emoji}</span><div><div style={{fontSize:13,fontWeight:700,color:C.t1}}>{g.name}</div>{ttrLabel&&<div style={{fontSize:11,color:C.t4,marginTop:1}}>{ttrLabel}</div>}{!linked&&<div style={{fontSize:10,color:C.t5,marginTop:1}}>No entry linked</div>}</div></div>
<div style={{textAlign:"right"}}><Mono color={g.color||C.green} size={13}>{fmtS(g.saved)}</Mono><div style={{fontSize:10,color:C.t4}}>of {fmtS(t)}</div>{g.autoTarget&&<div style={{fontSize:9,color:C.cyan,marginTop:1}}>auto · {g.autoTargetCount||3} months</div>}{AKAHU_ENABLED&&linkedBalance&&<div style={{fontSize:10,color:C.cyan,marginTop:2}}>Live · {linkedBalance.name}</div>}</div>
</Row>
<div style={{height:8,background:C.border,borderRadius:4,overflow:"hidden",marginBottom:8}}><div style={{height:"100%",width:`${pct}%`,background:`linear-gradient(90deg,${g.color||C.green},${g.color||C.green}88)`,borderRadius:4,transition:"width .6s ease"}}/></div>
{linked&&<div style={{display:"flex",alignItems:"center",gap:6,marginBottom:8,padding:"6px 10px",background:"rgba(110,231,183,.05)",borderRadius:8,border:`1px solid rgba(110,231,183,.1)`}}><span style={{fontSize:10,color:C.t4}}>Contributing</span><Mono color={C.green} size={11}>{fmt(contrib)}</Mono><span style={{fontSize:10,color:C.t4}}>per {pWord} via</span><span style={{fontSize:10,color:C.t2,fontWeight:600}}>{linked.label}</span></div>}
<div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.t4,alignItems:"center"}}>
<span><Mono color={C.t4} size={11}>{pct.toFixed(0)}%</Mono> · <Mono color={C.t4} size={11}>{fmtS(remaining)}</Mono> to go</span>
<div style={{display:"flex",gap:6}}>
<button onClick={()=>{const amt=Number(prompt(`Add to "${g.name}" ($):`));if(amt>0)setGoals(gs=>gs.map(x=>x.id===g.id?{...x,saved:x.saved+amt}:x));}} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:5,padding:"2px 7px",color:C.t3,fontSize:10,cursor:"pointer"}}>+ Add</button>
<button onClick={()=>{setEditDraft({...g});setEditingId(g.id);setShowAdd(false);}} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:5,padding:"2px 7px",color:C.t3,fontSize:10,cursor:"pointer"}}>✎ Edit</button>
<button onClick={()=>setGoals(gs=>gs.filter(x=>x.id!==g.id))} style={{background:"none",border:"none",color:C.t5,cursor:"pointer",fontSize:13}}>×</button>
</div>
</div>
</div>
);
})}
</div>
</div>
);
}

// ── ENTRY ROW ─────────────────────────────────────────────────
function EntryRow({entry,onDelete,onEdit,displayPeriod,swipeable}){
const[editing,setEditing]=useState(false);
const[draft,setDraft]=useState(entry);
const[swipeX,setSwipeX]=useState(0);
const[swiping,setSwiping]=useState(false);
const[showLog,setShowLog]=useState(false);
const[logAmt,setLogAmt]=useState("");
const[logMonth,setLogMonth]=useState(todayStr.slice(0,7));
const txStart=useRef(null),tyStart=useRef(null);
const REVEAL=72;
const isOneOff=entry.recur==="One-off";
const isVar=entry.recur==="Variable";
const pDays=PERIODS.find(p=>p.key===displayPeriod).days;
const displayed=isOneOff?entry.amount:periodAmt(entry,pDays);
const thisMonthActual=isVar&&entry.actuals?entry.actuals.find(a=>a.date===todayStr.slice(0,7)):null;
const save=()=>{onEdit({...draft,amount:Number(draft.amount)||0});setEditing(false);};
const logBill=()=>{const amt=Number(logAmt);if(!amt)return;const actuals=[...(entry.actuals||[]).filter(a=>a.date!==logMonth),{date:logMonth,amount:amt}].sort((a,b)=>a.date.localeCompare(b.date));onEdit({...entry,actuals});setLogAmt("");setShowLog(false);};
const onTS=e=>{if(!swipeable)return;txStart.current=e.touches[0].clientX;tyStart.current=e.touches[0].clientY;setSwiping(false);};
const onTM=e=>{if(!swipeable||txStart.current===null)return;const dx=e.touches[0].clientX-txStart.current,dy=e.touches[0].clientY-tyStart.current;if(!swiping&&Math.abs(dy)>Math.abs(dx))return;setSwiping(true);setSwipeX(Math.max(-REVEAL,Math.min(0,dx+(swipeX===-REVEAL?-REVEAL:0))));};
const onTE=()=>{if(!swipeable)return;if(swipeX<-REVEAL/2)setSwipeX(-REVEAL);else setSwipeX(0);setSwiping(false);txStart.current=null;};
const onClick=()=>{if(swipeX!==0){setSwipeX(0);return;}setEditing(true);};
if(editing)return(
<div style={{background:C.card,border:`1px solid ${C.green}`,borderRadius:12,padding:14,marginBottom:8}}>
<div style={{fontSize:12,fontWeight:700,color:C.green,marginBottom:12}}>Edit Entry</div>
<div className="tt" style={{marginBottom:10}}>
<button className={`tb ${draft.type==="income"?"inc":"off"}`} onClick={()=>setDraft(d=>({...d,type:"income",category:INCOME_CATS[0]}))}>Income</button>
<button className={`tb ${draft.type==="expense"?"exp":"off"}`} onClick={()=>setDraft(d=>({...d,type:"expense",category:EXPENSE_CATS[0]}))}>Expense</button>
</div>
<label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Description</label>
<input className="fi" value={draft.label} onChange={e=>setDraft(d=>({...d,label:e.target.value}))} style={{marginBottom:8}}/>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Category</label><select className="fi" value={draft.category} onChange={e=>setDraft(d=>({...d,category:e.target.value}))}>{(draft.type==="income"?INCOME_CATS:EXPENSE_CATS).map(c=><option key={c}>{c}</option>)}</select></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>{draft.recur==="Variable"?"Estimate ($)":"Amount ($)"}</label><input className="fi" type="text" inputMode="decimal" value={draft.amount} onFocus={e=>e.target.select()} onChange={e=>setDraft(d=>({...d,amount:typed(e)}))}/></div>
</div>
<div style={{marginBottom:8}}><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Frequency</label><div className="hscroll">{RECUR_OPT.map(r=><button key={r} className={`rb ${draft.recur===r?(r==="One-off"||r==="Variable"?"oo":"on"):""}`} onClick={()=>setDraft(d=>({...d,recur:r}))}>{r}</button>)}</div>{draft.recur==="Variable"&&<div style={{fontSize:10,color:C.amber,marginTop:5}}>Monthly estimate — log actual bills via the Entries tab.</div>}</div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>{draft.recur==="One-off"?"Date":"Start Date"}</label><input className="fi" type="date" value={draft.startDate} onChange={e=>setDraft(d=>({...d,startDate:e.target.value}))}/></div>
<div style={{display:"flex",gap:8,marginTop:10}}>
<GradBtn onClick={save} style={{flex:1,width:"auto",padding:"9px"}}>Save</GradBtn>
<Btn onClick={()=>{setDraft(entry);setEditing(false);}} style={{flex:1,padding:"9px"}}>Cancel</Btn>
<Btn onClick={()=>{onDelete(entry.id);setEditing(false);}} bg="rgba(251,113,133,.12)" border={C.red} color={C.red} style={{padding:"9px 12px"}}>Delete</Btn>
</div>
</div>
);
if(isVar&&showLog)return(
<div style={{background:C.card,border:`1px solid ${C.amber}`,borderRadius:12,padding:14,marginBottom:8}}>
<Row mb={12}><div style={{fontSize:12,fontWeight:700,color:C.amber}}>Log Bill — {entry.label}</div><button onClick={()=>setShowLog(false)} style={{background:"none",border:"none",color:C.t4,fontSize:18,cursor:"pointer"}}>×</button></Row>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12}}>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Month (YYYY-MM)</label><input className="fi" type="text" placeholder="e.g. 2025-07" value={logMonth} onChange={e=>setLogMonth(e.target.value)} style={{padding:"8px 12px"}}/></div>
<div><label style={{fontSize:11,color:C.t3,display:"block",marginBottom:4}}>Amount ($)</label><input className="fi" type="text" inputMode="decimal" placeholder={String(entry.amount)} value={logAmt} onFocus={e=>e.target.select()} onChange={e=>setLogAmt(typed(e))} style={{padding:"8px 12px"}}/></div>
</div>
<button onClick={logBill} style={{width:"100%",background:`linear-gradient(135deg,${C.amber},#f59e0b)`,border:"none",borderRadius:8,padding:"9px",color:C.bg,fontWeight:700,fontSize:12,cursor:"pointer",marginBottom:12}}>Log Bill</button>
{entry.actuals&&entry.actuals.length>0&&(
<div style={{borderTop:`1px solid ${C.border}`,paddingTop:10}}>
<div style={{fontSize:10,color:C.t4,marginBottom:6,textTransform:"uppercase",letterSpacing:".06em"}}>Bill History</div>
{[...entry.actuals].sort((a,b)=>b.date.localeCompare(a.date)).map(a=>(
<div key={a.date} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"4px 0",borderBottom:`1px solid ${C.bg}`}}>
<span style={{fontSize:11,color:C.t3}}>{a.date}</span>
<div style={{display:"flex",alignItems:"center",gap:10}}>
<Mono color={C.t1} size={12}>{fmt(a.amount)}</Mono>
<span style={{fontSize:10,fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",color:a.amount>entry.amount?C.red:C.green}}>{a.amount>entry.amount?`+${fmt(a.amount-entry.amount)} est`:a.amount<entry.amount?`-${fmt(entry.amount-a.amount)} est`:""}</span>
<button onClick={()=>onEdit({...entry,actuals:entry.actuals.filter(x=>x.date!==a.date)})} style={{background:"none",border:"none",color:C.t5,cursor:"pointer",fontSize:13}}>×</button>
</div>
</div>
))}
</div>
)}
</div>
);
return(
<div style={{marginBottom:6}}>
<div style={{position:"relative",borderRadius:10}}>
{swipeX<0&&<div style={{position:"absolute",right:0,top:0,bottom:0,width:REVEAL,display:"flex",alignItems:"center",justifyContent:"center"}}><button onClick={()=>onDelete(entry.id)} style={{background:"#ef4444",border:"none",cursor:"pointer",width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center",borderRadius:"0 10px 10px 0"}}><svg width="22" height="22" viewBox="0 0 24 24" fill="none"><polyline points="3,6 5,6 21,6" stroke="white" strokeWidth="2" strokeLinecap="round"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" stroke="white" strokeWidth="2" strokeLinecap="round"/><path d="M10 11v6M14 11v6" stroke="white" strokeWidth="2" strokeLinecap="round"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" stroke="white" strokeWidth="2" strokeLinecap="round"/></svg></button></div>}
<div onTouchStart={onTS} onTouchMove={onTM} onTouchEnd={onTE} onClick={onClick}
style={{display:"flex",alignItems:"center",gap:12,padding:"10px 14px",borderRadius:10,background:entry.type==="income"?C.incDk:C.expDk,borderLeft:`3px solid ${isVar?C.amber:entry.type==="income"?C.green:C.red}`,cursor:"pointer",transform:`translateX(${swipeX}px) translateZ(0)`,transition:swiping||swipeX===0?"none":"transform .2s ease",position:"relative",zIndex:1}}>
<div style={{width:8,height:8,borderRadius:"50%",background:CAT_COLORS[entry.category]||C.t2,flexShrink:0}}/>
<div style={{flex:1,minWidth:0}}>
<div style={{fontSize:13,fontWeight:600,color:C.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{entry.label}</div>
<div style={{fontSize:11,color:C.t2,marginTop:2}}>{entry.category} · {isVar?"Variable":entry.recur} {isOneOff?`· ${entry.startDate}`:`from ${entry.startDate}`}{isVar&&thisMonthActual&&<span style={{color:C.amber,marginLeft:6}}>· actual logged</span>}</div>
</div>
<div style={{textAlign:"right",flexShrink:0}}>
<Mono color={entry.type==="income"?C.green:C.red} size={14}>{entry.type==="income"?"+":"−"}{fmt(displayed)}</Mono>
{!isOneOff&&!isVar&&<div style={{fontSize:10,color:C.t4}}>per {PWORD[displayPeriod]||displayPeriod}</div>}
{isVar&&<div style={{fontSize:10,color:C.amber}}>{thisMonthActual?"this month":"est."}</div>}
{isOneOff&&<div style={{fontSize:10,color:C.amber}}>one-off</div>}
</div>
<div style={{color:C.t5,fontSize:12,flexShrink:0}}>✎</div>
</div>
</div>
{isVar&&swipeable&&<button onClick={()=>setShowLog(true)} style={{width:"100%",marginTop:3,background:"rgba(251,191,36,.08)",border:`1px solid rgba(251,191,36,.2)`,borderRadius:8,padding:"5px",color:C.amber,fontSize:11,fontWeight:600,cursor:"pointer"}}>📋 Log bill{entry.actuals&&entry.actuals.length>0?` · ${entry.actuals.length} logged`:""}</button>}
</div>
);
}

function TransactionRow({t,akahuAccountMap,isEditing,setTxEditingId,categoryRules,setCategoryRules,setSyncedTransactions,onDelete}){
const[swipeX,setSwipeX]=useState(0);
const[swiping,setSwiping]=useState(false);
const txStart=useRef(null),tyStart=useRef(null);
const REVEAL=72;
const onTS=e=>{txStart.current=e.touches[0].clientX;tyStart.current=e.touches[0].clientY;setSwiping(false);};
const onTM=e=>{if(txStart.current===null)return;const dx=e.touches[0].clientX-txStart.current,dy=e.touches[0].clientY-tyStart.current;if(!swiping&&Math.abs(dy)>Math.abs(dx))return;setSwiping(true);setSwipeX(Math.max(-REVEAL,Math.min(0,dx+(swipeX===-REVEAL?-REVEAL:0))));};
const onTE=()=>{if(swipeX<-REVEAL/2)setSwipeX(-REVEAL);else setSwipeX(0);setSwiping(false);txStart.current=null;};
const accountName=akahuAccountMap[t.account]?.name||'Unknown';
const catColor=CAT_COLORS[t.ledgerlyCategory]||C.t3;
return(
<div style={{marginBottom:6}}>
<div style={{position:"relative",borderRadius:10}}>
{swipeX<0&&<div style={{position:"absolute",right:0,top:0,bottom:0,width:REVEAL,display:"flex",alignItems:"center",justifyContent:"center"}}>
<button onClick={()=>{if(window.confirm("Delete this transaction? This only removes it from Ledgerly — it won't affect your bank account.")){onDelete(t.id);setTxEditingId(null);}}} style={{background:"#ef4444",border:"none",cursor:"pointer",width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center",borderRadius:"0 10px 10px 0"}}>
<svg width="22" height="22" viewBox="0 0 24 24" fill="none"><polyline points="3,6 5,6 21,6" stroke="white" strokeWidth="2" strokeLinecap="round"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" stroke="white" strokeWidth="2" strokeLinecap="round"/><path d="M10 11v6M14 11v6" stroke="white" strokeWidth="2" strokeLinecap="round"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" stroke="white" strokeWidth="2" strokeLinecap="round"/></svg>
</button>
</div>}
<div onTouchStart={onTS} onTouchMove={onTM} onTouchEnd={onTE}
onClick={()=>{if(swipeX!==0){setSwipeX(0);return;}setTxEditingId(isEditing?null:t.id);}}
style={{background:t.needsReview?"rgba(251,191,36,.06)":C.bg,border:`1px solid ${t.needsReview?"rgba(251,191,36,.3)":C.border}`,borderLeft:`3px solid ${t.needsReview?C.amber:catColor}`,borderRadius:10,padding:"10px 12px",cursor:"pointer",transform:`translateX(${swipeX}px) translateZ(0)`,transition:swiping||swipeX===0?"none":"transform .2s ease",position:"relative",zIndex:1}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
<div style={{flex:1,minWidth:0}}>
<div style={{fontSize:13,fontWeight:600,color:C.t1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{t.merchant||t.description}</div>
<div style={{fontSize:10,color:C.t3,marginTop:2,display:"flex",gap:8,alignItems:"center"}}>
<span>{t.date}</span><span>·</span><span>{accountName}</span><span>·</span>
<span style={{color:catColor}}>{t.ledgerlyCategory}</span>
{t.linkedRepaymentId&&<span style={{background:"rgba(6,182,212,.12)",color:C.cyan,borderRadius:4,padding:"1px 5px",fontSize:9,fontWeight:700}}>→ {akahuAccountMap[t.linkedLoanAccount]?.name||'loan'}</span>}
{t.needsReview&&<span style={{background:"rgba(251,191,36,.15)",color:C.amber,borderRadius:4,padding:"1px 5px",fontSize:9,fontWeight:700}}>Review</span>}
</div>
</div>
<div style={{textAlign:"right",flexShrink:0,marginLeft:12}}>
<span style={{fontFamily:"'DM Sans',sans-serif",fontWeight:700,fontSize:13,letterSpacing:"-0.02em",color:t.ledgerlyType==="income"?C.green:C.red}}>
{t.ledgerlyType==="income"?"+":"−"}{Math.abs(t.amount).toLocaleString("en-NZ",{minimumFractionDigits:2,maximumFractionDigits:2})}
</span>
</div>
</div>
</div>
</div>
{isEditing&&(
<div style={{marginTop:10,borderTop:`1px solid ${C.border}`,paddingTop:10}} onClick={e=>e.stopPropagation()}>
<div style={{fontSize:11,color:C.t3,marginBottom:6}}>Recategorise</div>
<div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
<select className="fi" defaultValue={t.ledgerlyCategory} onChange={e=>{const newCat=e.target.value;const newType=BANK_INCOME_CATS.includes(newCat)?'income':'expense';setSyncedTransactions(prev=>prev.map(x=>x.id===t.id?{...x,ledgerlyCategory:newCat,ledgerlyType:newType,needsReview:false,userEdited:true}:x));}} style={{flex:1,padding:"7px 10px",fontSize:13}}>
<optgroup label="Expenses">{EXPENSE_CATS.map(c=><option key={c} value={c}>{c}</option>)}</optgroup>
<optgroup label="Income">{BANK_INCOME_CATS.map(c=><option key={c} value={c}>{c}</option>)}</optgroup>
</select>
<button onClick={()=>{const newCat=t.ledgerlyCategory;const newType=BANK_INCOME_CATS.includes(newCat)?'income':'expense';const merchant=t.merchant||null;const matchField=merchant?'merchant':'description';const matchValue=(merchant||t.description||'').trim();setCategoryRules(prev=>{const exists=prev.find(r=>r.matchValue&&r.matchValue.toLowerCase()===matchValue.toLowerCase()||r.merchant&&r.merchant.toLowerCase()===matchValue.toLowerCase());if(exists)return prev.map(r=>{const key=r.matchValue&&r.matchValue.toLowerCase()===matchValue.toLowerCase()||r.merchant&&r.merchant.toLowerCase()===matchValue.toLowerCase();return key?{...r,matchField,matchValue,ledgerlyCategory:newCat,ledgerlyType:newType}:r;});return[...prev,{id:Date.now(),matchField,matchValue,ledgerlyCategory:newCat,ledgerlyType:newType}];});const matchValueLower=matchValue.toLowerCase();setSyncedTransactions(prev=>prev.map(x=>{const xVal=((matchField==='merchant'?x.merchant:x.description)||'').toLowerCase();if(x.id===t.id)return{...x,ledgerlyCategory:newCat,ledgerlyType:newType,needsReview:false,userEdited:true};if(xVal===matchValueLower)return{...x,ledgerlyCategory:newCat,ledgerlyType:newType,needsReview:false};return x;}));setTxEditingId(null);}} style={{background:"rgba(110,231,183,.1)",border:`1px solid ${C.green}`,borderRadius:8,padding:"7px 12px",color:C.green,fontSize:11,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap"}}>Save as rule</button>
<button onClick={()=>{if(window.confirm("Delete this transaction? This only removes it from Ledgerly — it won't affect your bank account.")){onDelete(t.id);setTxEditingId(null);}}} style={{background:"rgba(251,113,133,.12)",border:`1px solid ${C.red}`,borderRadius:8,padding:"7px 12px",color:C.red,fontSize:11,fontWeight:700,cursor:"pointer"}}>Delete</button>
<button onClick={()=>setTxEditingId(null)} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:8,padding:"7px 12px",color:C.t4,fontSize:11,cursor:"pointer"}}>Cancel</button>
</div>
<div style={{fontSize:10,color:C.t4,marginTop:6}}>"Save as rule" will automatically categorise all future {t.merchant||t.description} transactions</div>
<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginTop:10,paddingTop:10,borderTop:`1px solid ${C.border}`}}>
<div style={{fontSize:11,color:C.t3,maxWidth:'75%'}}>Doesn't repeat? (counts now, but stays out of averages, projections and your Freedom date)</div>
<button aria-label="Doesn't repeat" onClick={()=>setSyncedTransactions(prev=>prev.map(x=>x.id===t.id?{...x,oneOff:x.oneOff?undefined:true}:x))} style={{background:t.oneOff?'rgba(110,231,183,.15)':'none',border:`1px solid ${t.oneOff?C.green:C.t5}`,borderRadius:6,padding:'4px 10px',color:t.oneOff?C.green:C.t4,fontSize:11,fontWeight:600,cursor:'pointer',flexShrink:0}}>{t.oneOff?'Yes':'No'}</button>
</div>
{t.ledgerlyType==='expense'&&!t.isSavingsDeposit&&!t.isSinkingFundDeposit&&!t.isSinkingFundPayout&&!SAVINGS_CATS.has(t.ledgerlyCategory)&&(
<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginTop:10,paddingTop:10,borderTop:`1px solid ${C.border}`}}>
<div style={{fontSize:11,color:C.t3,maxWidth:'75%'}}>Funded from a sinking fund? (already set aside, so it's left out of Outgoings, Expense Ratio and Spending by Category, but stays in the daily chart and calendar)</div>
<button aria-label="Funded from a sinking fund" onClick={()=>setSyncedTransactions(prev=>prev.map(x=>x.id===t.id?{...x,fundedFromTreat:x.fundedFromTreat==='sinking'?undefined:'sinking'}:x))} style={{background:t.fundedFromTreat==='sinking'?'rgba(110,231,183,.15)':'none',border:`1px solid ${t.fundedFromTreat==='sinking'?C.green:C.t5}`,borderRadius:6,padding:'4px 10px',color:t.fundedFromTreat==='sinking'?C.green:C.t4,fontSize:11,fontWeight:600,cursor:'pointer',flexShrink:0}}>{t.fundedFromTreat==='sinking'?'Yes':'No'}</button>
</div>
)}
</div>
)}
</div>
);
}

// ── SEED DATA ─────────────────────────────────────────────────
const SEED=[
{id:1,type:"income",label:"Salary",category:"Salary",amount:5500,recur:"Monthly",startDate:"2025-01-01"},
{id:2,type:"expense",label:"Mortgage Payment",category:"Mortgage",amount:1800,recur:"Monthly",startDate:"2025-01-01"},
{id:3,type:"expense",label:"Rates",category:"Rates",amount:80,recur:"Monthly",startDate:"2025-01-01"},
{id:4,type:"expense",label:"Groceries",category:"Groceries",amount:220,recur:"Fortnightly",startDate:"2025-01-06"},
{id:5,type:"expense",label:"House Insurance",category:"Insurance",amount:1200,recur:"Yearly",startDate:"2025-03-01"},
{id:6,type:"expense",label:"Emergency Fund",category:"Savings Goal",amount:200,recur:"Monthly",startDate:"2025-01-01"},
{id:7,type:"expense",label:"Sharesies",category:"Investments",amount:300,recur:"Monthly",startDate:"2025-01-01"},
{id:8,type:"income",label:"Moving Bonus",category:"Other Income",amount:500,recur:"One-off",startDate:"2025-03-13"},
];

// ── LOCAL STORAGE ─────────────────────────────────────────────
const loadLS=(key,fallback)=>{try{const s=localStorage.getItem(key);return s?JSON.parse(s):fallback;}catch{return fallback;}};
// Save to this browser. If it refuses (storage full) the old saved value stays, the app keeps running, and
// "Storage full" shows until that key saves again.
const unsavedKeys=new Map(); // key → the value that couldn't be saved, so an export can still include it
function saveLS(key,value){
const before=unsavedKeys.size;
try{localStorage.setItem(key,value);unsavedKeys.delete(key);}catch(err){unsavedKeys.set(key,value);console.warn(`Could not save ${key}: storage is full`);}
if(unsavedKeys.size!==before)window.dispatchEvent(new Event('ledgerly-storage'));
}
// Access key for the bank functions. Deliberately not ft_-prefixed: backups export every ft_ key and
// importing one clears them, so this name keeps the key out of backups and safe during an import.
const API_KEY_LS='ledgerly_api_key';
const AKAHU_ENABLED=localStorage.getItem('ft_akahu_enabled')==='true';
const confirmAkahuOff=()=>window.confirm('Turn off bank sync? Your saved transactions are kept.');

// ── AKAHU SYNC PROCESSING ─────────────────────────────────────
const CATEGORY_MAP={'Food':'Groceries','Supermarkets and grocery stores':'Groceries','Restaurants and cafes':'Eating & Drinking Out','Fast food':'Eating & Drinking Out','Transport':'Transport','Fuel stations':'Transport','Public transport':'Transport','Parking':'Transport','Utilities':'Utilities','Insurance':'Insurance','Health':'Health','Medical':'Health','Hair and beauty':'Personal Care','Pharmacy':'Personal Care','Department stores':'Shopping','General merchandise':'Shopping','Home and garden retail':'Shopping','Gyms and fitness':'Sports & Leisure','Sport and recreation':'Sports & Leisure','Entertainment':'Entertainment','Pet stores':'Pet Care','Veterinary':'Pet Care','Hardware and garden':'Garden & Home','Charities and donations':'Gifts & Donations','Gifts':'Gifts & Donations','Clothing':'Clothing','Education':'Other','Government':'Other','Rates':'Rates','Subscriptions':'Subscriptions','Travel':'Travel','Airlines':'Travel','Hotels and accommodation':'Travel','Car rental':'Travel','Vehicle maintenance':'Car & Maintenance','Automotive':'Car & Maintenance','Fines and penalties':'Fines','Government charges':'Fines'};
const INCOME_CATEGORY_MAP={'Salary':'Salary','Income':'Salary','Government':'Government Benefits','Tax refund':'Government Benefits','Investment':'Investment Returns'};
function buildUpdatedAccountMap(currentMap,balanceItems,liabilities,accountSettings){
const updated={...currentMap};
(balanceItems||[]).forEach(item=>{
const userSetting=(accountSettings||{})[item.id];
const matchedRuleKey=Object.keys(AKAHU_ACCOUNT_RULES).find(name=>name.toLowerCase().trim()===(item.name||'').toLowerCase().trim());
const rule=matchedRuleKey?AKAHU_ACCOUNT_RULES[matchedRuleKey]:null;
const treat=userSetting?.treat||rule?.treat||'transactions';
const depositCategory=userSetting?.depositCategory!==undefined?userSetting.depositCategory:rule?.depositCategory;
updated[item.id]={name:item.name,treat,depositCategory,hasRule:!!(userSetting?.treat||rule),configured:!!userSetting,isLive:true};
});
liabilities.forEach(l=>{
if(l.akahuAccountId&&!updated[l.akahuAccountId]){
updated[l.akahuAccountId]={name:l.label,treat:'transactions',hasRule:false};
}
});
return updated;
}
function categorizeTransaction(t,{updatedAccountMap,liabilityAccountIds,categoryRules}){
const treat=(updatedAccountMap[t.account]||{treat:'transactions'}).treat;
if(treat==='balance_only')return null;
const descUpper=(t.description||'').toUpperCase();
if(['GROSS CR INTEREST','INTEREST CREDIT','CR INTEREST'].some(p=>descUpper.includes(p))){
return{...t,amount:Math.abs(t.amount),ledgerlyType:'income',ledgerlyCategory:'Investment Returns',needsReview:false};
}
if(treat==='savings'&&t.amount>0){
const depositCat=(updatedAccountMap[t.account]||{}).depositCategory||'Savings Goal';
return{...t,ledgerlyCategory:depositCat,ledgerlyType:'expense',isSavingsDeposit:true,needsReview:false};
}
if(treat==='sinking'){
const depositCat=(updatedAccountMap[t.account]||{}).depositCategory||'Other';
if(t.amount>0){
return{...t,ledgerlyCategory:depositCat,ledgerlyType:'expense',isSinkingFundDeposit:true,needsReview:false};
}
return{...t,ledgerlyCategory:depositCat,ledgerlyType:'expense',isSinkingFundPayout:true,needsReview:false};
}
if(treat==='loan'){
if(t.amount>0)return{...t,ledgerlyCategory:'Debt Repayment',ledgerlyType:'expense',isDebtRepayment:true,needsReview:false};
return null;
}
if(liabilityAccountIds.has(t.account)){
if(t.amount>0)return{...t,ledgerlyCategory:'Debt Repayment',ledgerlyType:'expense',isDebtRepayment:true,needsReview:false};
return null;
}
const ledgerlyType=t.amount>=0?'income':'expense';
const merchant=t.merchant||null;
const rule=categoryRules.find(r=>{const rMatchField=r.matchField||'merchant';const rMatchValue=(r.matchValue||r.merchant||'').toLowerCase();if(!rMatchValue)return false;if(rMatchField==='merchant'){return merchant&&merchant.toLowerCase()===rMatchValue;}return(t.description||'').toLowerCase()===rMatchValue;});
if(rule)return{...t,ledgerlyType:rule.ledgerlyType,ledgerlyCategory:rule.ledgerlyCategory,needsReview:false};
const map=ledgerlyType==='income'?INCOME_CATEGORY_MAP:CATEGORY_MAP;
const mapped=t.akahuCategory?map[t.akahuCategory]:undefined;
return{...t,ledgerlyType,ledgerlyCategory:mapped||'Other',needsReview:!mapped};
}
// A bank function's reply, checked. Throws a SyncReplyError with a reason that can be shown.
class SyncReplyError extends Error{}
async function readSyncReply(res,what){
let data=null;
try{data=await res.json();}catch{/* not JSON: handled below */}
if(!res.ok)throw new SyncReplyError((data&&data.message)||`the ${what} request failed (${res.status})`);
if(!data||!Array.isArray(data.items))throw new SyncReplyError(`the ${what} reply wasn't readable`);
return data;
}
const NEVER_TRANSFER_TYPES=new Set(['EFTPOS','DIRECT DEBIT','PAYMENT','ATM','CREDIT CARD']);
function canBeTransferLeg(t){
return !NEVER_TRANSFER_TYPES.has((t.type||'').toUpperCase());
}
// ── SINKING FUND → LOAN REPAYMENTS ──
// A sinking fund paying a home loan shows up twice: the payout leaving the fund and the repayment
// arriving on the loan. Pair them one-to-one (same amount, dates within a day, any type or time gap;
// closest timestamp first). The repayment stays for Home Equity but is hidden as spending.
const txWhen=t=>t.timestamp?new Date(t.timestamp).getTime():parseDt(t.date).getTime();
const isLinkedLeg=t=>!!(t.linkedPayoutId||t.linkedRepaymentId);
function matchSinkingLoanPairs(txns){
const payouts=txns.filter(t=>t.isSinkingFundPayout&&t.amount<0&&!t.linkedRepaymentId);
const repays=txns.filter(t=>t.isDebtRepayment&&t.amount>0&&!t.linkedPayoutId);
const cands=[];
repays.forEach(r=>payouts.forEach(p=>{
if(Math.round(Math.abs(r.amount)*100)!==Math.round(Math.abs(p.amount)*100))return;
if(Math.abs(daysBetween(parseDt(p.date),parseDt(r.date)))>1)return;
cands.push({r,p,diff:Math.abs(txWhen(r)-txWhen(p))});
}));
cands.sort((a,b)=>a.diff-b.diff);
const usedR=new Set(),usedP=new Set(),links=[];
cands.forEach(c=>{if(usedR.has(c.r.id)||usedP.has(c.p.id))return;usedR.add(c.r.id);usedP.add(c.p.id);links.push({repaymentId:c.r.id,payoutId:c.p.id,loanAccount:c.r.account});});
return links;
}
function applySinkingLoanLinks(txns,links){
if(!links.length)return txns;
const byR={},byP={};links.forEach(l=>{byR[l.repaymentId]=l;byP[l.payoutId]=l;});
return txns.map(t=>byR[t.id]?{...t,fundedFromTreat:'sinking',linkedPayoutId:byR[t.id].payoutId}:byP[t.id]?{...t,linkedRepaymentId:byP[t.id].repaymentId,linkedLoanAccount:byP[t.id].loanAccount}:t);
}
// Diagnostic: why the general transfer matcher never paired these legs.
function diagnoseLoanRepayments(txns,accountMap,dayKey){
const day=parseDt(dayKey);const near=t=>Math.abs(daysBetween(parseDt(t.date),day))<=1;
const repays=txns.filter(t=>t.isDebtRepayment&&near(t)),payouts=txns.filter(t=>t.isSinkingFundPayout&&near(t));
if(!repays.length&&!payouts.length)return null;
const leg=t=>({id:t.id,account:`${accountMap[t.account]?.name||'?'} (${t.account})`,type:t.type||'(none)',timestamp:t.timestamp||'(none)',date:t.date,amount:t.amount,description:t.description,category:t.ledgerlyCategory});
const rows=repays.map(r=>{const p=payouts.find(x=>Math.round(Math.abs(x.amount)*100)===Math.round(Math.abs(r.amount)*100));
if(!p)return{repayment:leg(r),payout:null,reasons:['no payout with the same amount within a day']};
const reasons=[];
if(!canBeTransferLeg(r))reasons.push(`repayment type ${r.type} is in NEVER_TRANSFER_TYPES`);
if(!canBeTransferLeg(p))reasons.push(`payout type ${p.type} is in NEVER_TRANSFER_TYPES`);
const mins=Math.abs(txWhen(r)-txWhen(p))/60000;if(mins>5)reasons.push(`${mins.toFixed(0)} minutes apart (limit 5)`);
if(!accountMap[r.account])reasons.push('loan account not in the account map');
if(!accountMap[p.account])reasons.push('sinking fund account not in the account map');
if(!reasons.length)reasons.push('would match, but the old rule removes the plain payout leg and keeps the repayment as spending');
return{repayment:leg(r),payout:leg(p),reasons};});
return rows;
}
// Special legs carry meaning of their own and are never removed as transfers; their partner is.
const isSpecialLeg=t=>!!(t.isDebtRepayment||t.isSavingsDeposit||t.isSinkingFundDeposit||t.userEdited);
// Both sides of a transfer are kept in storage. The side with no meaning of its own is hidden
// (hiddenTransfer) and stays out of everything shown or counted; see visibleTransactions in App.
const isPairedTransfer=t=>!!(t.hiddenTransfer||t.transferPartnerId);
// Pair transfer legs (same amount, opposite sign, two own accounts, within 5 minutes).
// Returns the ids to hide, who each leg paired with and, for debt repayments, the treat of the
// account that funded them. userEdited legs are never hidden.
function findTransferPairs(txns,updatedAccountMap){
const hideIds=new Set(),paired=new Set(),funded={},partner={};
txns.forEach((a,ai)=>{
if(paired.has(a.id)||!canBeTransferLeg(a)||isLinkedLeg(a)||isPairedTransfer(a))return;
let best=null,bestDiff=Infinity;
txns.forEach((b,bi)=>{
if(ai===bi||paired.has(b.id)||isLinkedLeg(b)||isPairedTransfer(b))return;
if(a.account===b.account)return;
if(!canBeTransferLeg(b))return;
if(!(a.amount===-b.amount&&a.amount!==0))return;
const bothOwnAccounts=updatedAccountMap[a.account]&&updatedAccountMap[b.account];
const timeDiff=Math.abs(new Date(a.timestamp||a.date)-new Date(b.timestamp||b.date));
if(bothOwnAccounts&&timeDiff<=5*60*1000&&timeDiff<bestDiff){best=b;bestDiff=timeDiff;}
});
if(!best)return;
paired.add(a.id);paired.add(best.id);partner[a.id]=best;partner[best.id]=a;
const aSpecial=isSpecialLeg(a),bSpecial=isSpecialLeg(best);
const treatOf=acc=>(updatedAccountMap[acc]||{}).treat||'transactions';
if(aSpecial&&!bSpecial){if(a.isDebtRepayment)funded[a.id]=treatOf(best.account);hideIds.add(best.id);}
else if(bSpecial&&!aSpecial){if(best.isDebtRepayment)funded[best.id]=treatOf(a.account);hideIds.add(a.id);}
else[a,best].forEach(x=>{if(!x.userEdited)hideIds.add(x.id);});
});
return{hideIds,funded,partner};
}
// Mark paired legs. isStored: rows already in the app; a stored leg with meaning of its own stays visible.
function applyTransferPairs(txns,{hideIds,funded,partner},isStored=()=>false){
const hides=t=>hideIds.has(t.id)&&!(isStored(t)&&isSpecialLeg(t));
return txns.map(t=>{
const other=partner[t.id];if(!other||!(hides(t)||hides(other)))return t; // nothing to hide: not a transfer
const next={...t,transferPartnerId:other.id};
if(hides(t)){next.hiddenTransfer=true;next.transferAccount=other.account;}
if(funded[t.id]&&!(isStored(t)&&t.fundedFromTreat))next.fundedFromTreat=funded[t.id];
return next;
});
}
// Money that left savings accounts for a non-savings account of yours, from the hidden transfer legs.
function savingsWithdrawn(transactions,{start,end},accountMap){
const a=dateKey(start),b=dateKey(end);const isSav=id=>(accountMap[id]||{}).treat==='savings';
return transactions.filter(t=>t.hiddenTransfer&&t.amount<0&&t.date>=a&&t.date<=b&&isSav(t.account)&&!isSav(t.transferAccount)).reduce((s,t)=>s+Math.abs(t.amount),0);
}
const txFingerprint=t=>`${t.timestamp||t.date}|${Math.abs(t.amount)}|${t.description||''}`;
// ── MIGRATED IDS ──
// When a bank moves to official open banking, Akahu issues new ids and gives the old one as migratedFrom.
const migratedIdMap=items=>Object.fromEntries((items||[]).filter(x=>x.migratedFrom&&x.migratedFrom!==x.id).map(x=>[x.migratedFrom,x.id]));
// One stored item (goal, bill, asset, liability, mortgage portion) with its account links moved to new ids.
function remapAccountLinks(o,accMap){
let next=o;
if(accMap[o.akahuAccountId])next={...next,akahuAccountId:accMap[o.akahuAccountId]};
if((o.offsetAccountIds||[]).some(id=>accMap[id]))next={...next,offsetAccountIds:[...new Set(o.offsetAccountIds.map(id=>accMap[id]||id))]};
return next;
}
// An object keyed by account id (account map, account settings). Settings already on the new id win.
function remapAccountKeys(obj,accMap){
if(!Object.keys(obj).some(k=>accMap[k]))return obj;
const out={};
Object.entries(obj).forEach(([k,v])=>{if(!accMap[k])out[k]={...(out[k]||{}),...v};else out[accMap[k]]={...v,...(out[accMap[k]]||{})};});
return out;
}
// ── ONE SYNC ──
// Banks change transactions for a while after they first appear, so each sync re-reads this many days.
const LOOKBACK_DAYS=14;
// Undo a pairing, so the row can be matched afresh (its partner changed or went away).
const unpair=t=>{const{hiddenTransfer,transferPartnerId,transferAccount,linkedPayoutId,linkedRepaymentId,linkedLoanAccount,...rest}=t;if(linkedPayoutId||(transferPartnerId&&t.isDebtRepayment))delete rest.fundedFromTreat;return rest;};
// Point rows at new transaction or account ids, wherever a row stores one. Keeps everything else.
function remapTxRows(rows,txMap,accMap={}){
if(!Object.keys(txMap).length&&!Object.keys(accMap).length)return rows;
const out=[],seen=new Set();
rows.forEach(t=>{
const next={...t};
['id','linkedPayoutId','linkedRepaymentId','transferPartnerId'].forEach(k=>{if(txMap[next[k]])next[k]=txMap[next[k]];});
['account','linkedLoanAccount','transferAccount'].forEach(k=>{if(accMap[next[k]])next[k]=accMap[next[k]];});
if(seen.has(next.id))return;seen.add(next.id);out.push(next);
});
return out;
}
// Worked out in full from what's stored and what the bank returned. Pure: the same input always gives
// the same rows, and running it again changes nothing. `added` is the rows new to the app and visible.
// items must be a complete, successful reply covering at least LOOKBACK_DAYS before the newest stored row.
function applySync(stored,items,{updatedAccountMap,liabilityAccountIds,categoryRules,deletedIds=[]}){
const newest=stored.reduce((m,t)=>t.date>m?t.date:m,'');
const windowKey=newest?addDaysKey(newest,-LOOKBACK_DAYS):'';
const deleted=new Set(deletedIds);
const incoming=items.filter(t=>!deleted.has(t.id)).map(({migratedFrom,...t})=>{const localDate=localDateFromTimestamp(t.timestamp||t.date);return localDate?{...t,date:localDate}:t;});
const processed=incoming.map(t=>categorizeTransaction(t,{updatedAccountMap,liabilityAccountIds,categoryRules})).filter(Boolean);
const returnedIds=new Set(items.map(t=>t.id)),returnedAccounts=new Set(items.map(t=>t.account));
let base=stored;
// Stored rows in the window that the bank no longer returns. An account that returned nothing loses nothing.
const missing=t=>newest&&t.date>=windowKey&&returnedAccounts.has(t.account)&&!returnedIds.has(t.id);
// Same transaction under a new id: keep the row, with its edits, and give it the new id.
const had=new Set(stored.map(t=>t.id)),fresh=processed.filter(t=>!had.has(t.id)),reissued={},taken=new Set();
stored.filter(missing).forEach(s=>{
const m=fresh.filter(f=>!taken.has(f.id)&&f.account===s.account&&f.amount===s.amount&&Math.abs(daysBetween(parseDt(f.date),parseDt(s.date)))<=3).sort((a,b)=>Math.abs(txWhen(a)-txWhen(s))-Math.abs(txWhen(b)-txWhen(s)))[0];
if(m){taken.add(m.id);reissued[s.id]=m.id;}
});
base=remapTxRows(base,reissued);
// Changed by the bank: take its details, keep the user's category, switches and notes.
const fromBank=new Map(processed.map(t=>[t.id,t]));const broken=new Set();
base=base.map(s=>{
const b=fromBank.get(s.id);if(!b)return s;
const fields=['amount','description','merchant','date','type','timestamp','akahuCategory'].filter(k=>(b[k]??null)!==(s[k]??null));
if(!fields.length)return s;
let next={...s};fields.forEach(k=>{next[k]=b[k];});
if(next.amount!==s.amount&&(isPairedTransfer(s)||isLinkedLeg(s))){broken.add(s.id);next=unpair(next);}
if(Math.sign(b.amount)!==Math.sign(s.amount)&&!s.userEdited){const{isSavingsDeposit,isSinkingFundDeposit,isSinkingFundPayout,isDebtRepayment,...rest}=next;next={...rest,...b};}
else if(s.needsReview&&!s.userEdited)next={...next,ledgerlyType:b.ledgerlyType,ledgerlyCategory:b.ledgerlyCategory,needsReview:b.needsReview};
return next;
});
// Dropped by the bank.
base=base.filter(t=>{if(!missing(t))return true;broken.add(t.id);return false;});
if(broken.size)base=base.map(t=>[t.transferPartnerId,t.linkedPayoutId,t.linkedRepaymentId].some(id=>broken.has(id))?unpair(t):t);
const storedIds=new Set(base.map(t=>t.id));const isStored=t=>storedIds.has(t.id);
let rows=[...base,...processed.filter(t=>!isStored(t))];
// Sinking fund → loan repayments first, over everything stored plus the new batch.
rows=applySinkingLoanLinks(rows,matchSinkingLoanPairs(rows));
// Then transfers: recent stored legs plus the new ones, so a leg stored in an earlier sync can still
// meet its partner.
// The fetch reaches a day further back than windowKey, so its partners must too.
const pairFrom=windowKey?addDaysKey(windowKey,-2):'';
rows=applyTransferPairs(rows,findTransferPairs(rows.filter(t=>!isStored(t)||t.date>=pairFrom),updatedAccountMap),isStored);
// Drop a new row the bank sent twice under two ids. Hidden legs can share a fingerprint, so skip them.
const seen=new Set(rows.filter(t=>isStored(t)&&returnedIds.has(t.id)&&!t.hiddenTransfer).map(txFingerprint));
rows=rows.filter(t=>{if(isStored(t)||t.hiddenTransfer)return true;const k=txFingerprint(t);if(seen.has(k))return false;seen.add(k);return true;});
return{transactions:rows,added:rows.filter(t=>!isStored(t)&&!t.hiddenTransfer)};
}

// ── CHECK AGAINST BANK ──
// Compare what the bank has from startKey with what's stored. Changes nothing. items must be a complete
// reply starting a few days before startKey, so rows near the edge can still find their match.
const MATCH_DAYS=3;
function compareWithBank(stored,items,{startKey,updatedAccountMap,liabilityAccountIds,categoryRules,deletedIds=[]}){
const deleted=new Set(deletedIds);
const bank=items.map(({migratedFrom,...t})=>({...t,date:localDateFromTimestamp(t.timestamp||t.date)||t.date,migratedFrom})).map(t=>categorizeTransaction(t,{updatedAccountMap,liabilityAccountIds,categoryRules})).filter(Boolean);
const storedById=new Map(stored.map(t=>[t.id,t]));const matchedStored=new Set(),matchedBank=new Set();
bank.forEach(b=>{const s=storedById.get(b.id)||storedById.get(b.migratedFrom);if(s){matchedStored.add(s.id);matchedBank.add(b.id);}});
// What's left, one-to-one on account, amount and nearby date, closest first: the same row under a new id.
const cands=[];
bank.filter(b=>!matchedBank.has(b.id)).forEach(b=>stored.forEach(s=>{
if(matchedStored.has(s.id)||s.account!==b.account||Math.round(s.amount*100)!==Math.round(b.amount*100))return;
if(Math.abs(daysBetween(parseDt(s.date),parseDt(b.date)))>MATCH_DAYS)return;
cands.push({b,s,gap:Math.abs(txWhen(b)-txWhen(s))});
}));
cands.sort((x,y)=>x.gap-y.gap).forEach(({b,s})=>{if(matchedBank.has(b.id)||matchedStored.has(s.id))return;matchedBank.add(b.id);matchedStored.add(s.id);});
// Not reported: transfers between your own accounts, and home loan repayments.
const own=new Set(Object.keys(findTransferPairs(bank,updatedAccountMap).partner));
matchSinkingLoanPairs(bank).forEach(l=>{own.add(l.payoutId);own.add(l.repaymentId);});
const prints=new Set(bank.filter(b=>matchedBank.has(b.id)).map(txFingerprint));
const missing=bank.filter(b=>!matchedBank.has(b.id)&&b.date>=startKey&&!own.has(b.id)&&!b.isDebtRepayment).map(({migratedFrom,...row})=>({row,label:deleted.has(row.id)?'you deleted this':prints.has(txFingerprint(row))?'same as one you have':null}));
// A payment and its reversal (a bounced payment, a refund) add up to nothing.
missing.forEach((x,i)=>{if(x.label)return;const y=missing.find((o,j)=>j>i&&!o.label&&o.row.account===x.row.account&&Math.round(o.row.amount*100)===-Math.round(x.row.amount*100)&&Math.abs(daysBetween(parseDt(o.row.date),parseDt(x.row.date)))<=MATCH_DAYS);if(y)x.label=y.label='cancels out';});
const accounts=new Set(bank.map(b=>b.account));
const extra=stored.filter(s=>!matchedStored.has(s.id)&&s.date>=startKey&&accounts.has(s.account)&&!s.hiddenTransfer&&!s.isDebtRepayment&&!s.isSavingsDeposit&&!s.isSinkingFundDeposit);
const byDate=(a,b)=>(b.row||b).date.localeCompare((a.row||a).date);
return{missing:missing.sort(byDate),extra:extra.sort(byDate)};
}
function BankCheck({onCheck,onAdd,onDelete,ignored,setIgnored,accountMap}){
const[open,setOpen]=useState(false);
const[start,setStart]=useState(()=>dateKey(addMonthsD(parseDt(todayStr),-6)));
const[busy,setBusy]=useState(false);
const[error,setError]=useState(null);
const[result,setResult]=useState(null);
const[ticked,setTicked]=useState({});
const[showIgnored,setShowIgnored]=useState(false);
const run=async()=>{
if(!start)return;setBusy(true);setError(null);setResult(null);
try{const r=await onCheck(start);if(r){setResult(r);setTicked(Object.fromEntries(r.missing.filter(x=>!x.label).map(x=>[x.row.id,true])));}}
catch(err){setError(err.full||`Check failed: ${err instanceof SyncReplyError?err.message.replace(/\.$/,''):'something went wrong'}. Nothing was changed.`);}
finally{setBusy(false);}
};
const ign=new Set(ignored);
const missing=result?result.missing.filter(x=>showIgnored||!ign.has(x.row.id)):[];
const ignoredCount=result?result.missing.filter(x=>ign.has(x.row.id)).length:0;
const chosen=missing.filter(x=>ticked[x.row.id]&&!ign.has(x.row.id)).map(x=>x.row);
const total=chosen.reduce((s,t)=>s+Math.abs(t.amount),0);
const small={background:'none',border:'none',color:C.t4,fontSize:11,cursor:'pointer',padding:'4px 0 4px 8px'};
const line=t=>(<div style={{flex:1,minWidth:0}}><div style={{fontSize:12,color:C.t1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{t.merchant||t.description}</div><div style={{fontSize:10,color:C.t4}}>{t.date} · {accountMap[t.account]?.name||'Unknown'} · {t.ledgerlyCategory}</div></div>);
const amount=t=><Mono color={t.amount>=0?C.green:C.red} size={12}>{t.amount>=0?'+':'−'}{fmt(t.amount)}</Mono>;
return(
<div style={{marginBottom:12}}>
<button onClick={()=>setOpen(v=>!v)} className={`rb ${open?'on':''}`} aria-expanded={open}>Check against bank</button>
{open&&<div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:'12px 14px',marginTop:8}}>
<div style={{fontSize:11,color:C.t3,lineHeight:1.5,marginBottom:8}}>Compares every connected account with what's in the app. Nothing changes until you choose.</div>
<div style={{display:'flex',gap:8,alignItems:'flex-end'}}>
<div style={{flex:1}}><label style={{fontSize:10,color:C.t3,display:'block',marginBottom:4}}>From</label><input className="fi" type="date" value={start} max={todayStr} onChange={e=>setStart(e.target.value)} style={{padding:'7px 10px'}}/></div>
<button onClick={run} disabled={busy||!start} className="rb on" style={{padding:'9px 14px',fontSize:12}}>{busy?'Checking...':'Check'}</button>
</div>
{error&&<div style={{background:'rgba(251,191,36,.08)',border:'1px solid rgba(251,191,36,.3)',borderRadius:8,padding:'8px 12px',marginTop:10,fontSize:12,color:C.amber}}>{error}</div>}
{result&&<>
<div data-testid="bank-missing" style={{marginTop:14}}>
<div style={{fontSize:12,fontWeight:700,color:C.t2,marginBottom:4}}>In the bank, not in the app ({missing.length})</div>
{!missing.length&&<div style={{fontSize:11,color:C.t5}}>Nothing missing.</div>}
{missing.map(({row,label})=>{const off=ign.has(row.id);return(
<div key={row.id} style={{display:'flex',alignItems:'center',gap:8,padding:'7px 0',borderTop:`1px solid ${C.border}`,opacity:off?.5:1}}>
<input type="checkbox" aria-label={`Add ${row.merchant||row.description}`} disabled={off} checked={!off&&!!ticked[row.id]} onChange={e=>{const v=e.target.checked;setTicked(k=>({...k,[row.id]:v}));}}/>
{line(row)}{label&&<span style={{fontSize:9,color:C.amber,whiteSpace:'nowrap'}}>{label}</span>}{amount(row)}
<button onClick={()=>setIgnored(p=>off?p.filter(x=>x!==row.id):[...p,row.id])} style={small}>{off?'Undo':'Ignore'}</button>
</div>);})}
{ignoredCount>0&&<button onClick={()=>setShowIgnored(v=>!v)} style={{...small,paddingLeft:0}}>{showIgnored?'Hide':'Show'} {ignoredCount} ignored</button>}
{chosen.length>0&&<div style={{marginTop:8}}><button onClick={()=>{if(!window.confirm(`Add ${chosen.length} transaction${chosen.length===1?'':'s'} (${fmt(total)})?`))return;onAdd(chosen);const ids=new Set(chosen.map(t=>t.id));setResult(r=>({...r,missing:r.missing.filter(x=>!ids.has(x.row.id))}));}} className="rb on" style={{padding:'9px 14px',fontSize:12}}>Add {chosen.length} selected · {fmt(total)}</button></div>}
</div>
<div data-testid="bank-extra" style={{marginTop:14}}>
<div style={{fontSize:12,fontWeight:700,color:C.t2,marginBottom:4}}>In the app, not in the bank ({result.extra.length})</div>
<div style={{fontSize:10,color:C.t5}}>{result.extra.length?'Possible duplicates.':'Nothing extra.'}</div>
{result.extra.map(t=>(
<div key={t.id} style={{display:'flex',alignItems:'center',gap:8,padding:'7px 0',borderTop:`1px solid ${C.border}`}}>
{line(t)}{amount(t)}
<button onClick={()=>{if(!window.confirm('Delete this transaction? This only removes it from Ledgerly — it won\'t affect your bank account.'))return;onDelete(t.id);setResult(r=>({...r,extra:r.extra.filter(x=>x.id!==t.id)}));}} style={{...small,color:C.red}}>Delete</button>
</div>))}
</div>
</>}
</div>}
</div>
);
}

// ── MONTHLY REVIEW ─────────────────────────────────────────────
const RATE_DEFS=[{k:'savingsRate',l:'Savings Rate',c:"#06b6d4"},{k:'freedomRate',l:'Freedom Rate',c:"#a78bfa"},{k:'homeEquityRate',l:'Home Equity',c:"#f1f5f9"},{k:'expenseRatio',l:'Expense Ratio',c:"#fbbf24"}];
const fmtPct=v=>v==null?'—':`${fmtN(v)}%`;
function MonthlyReview({y,m,transactions,kiwisaverCfg,repaymentSplits,heEstimates=[],snapshots,freedomPlan,portions,emergencyFund,bufferTarget,review,onNote,onClose,pastReviews}){
useEffect(()=>{const prev=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=prev;};},[]);
const monthName=MON_LONG[((m%12)+12)%12];
const freedomYearNow=freedomPlan&&freedomPlan.ready?freedomPlan.freedomYear:null;
const earliest=transactions.length?transactions.reduce((a,t)=>t.date<a?t.date:a,transactions[0].date):null;
const ctx={transactions,kiwisaverCfg,repaymentSplits,homeEquityEstimates:heEstimates};
const hasData=r=>earliest&&dateKey(r.fullEnd)>=earliest;
const rates=(k,c=ctx)=>{const r=monthRange(y,m+k);return hasData(r)?ratesForRange(r,c):null;};
const cur=rates(0),prev=rates(-1);
// the average leaves out rows marked "Doesn't repeat"; the single months keep them
const usualCtx={...ctx,transactions:transactions.filter(isRepeating),repaymentSplits:repaymentSplits.filter(isRepeating)};
const six=[0,-1,-2,-3,-4,-5].map(k=>rates(k,usualCtx)).filter(Boolean);
const avg=key=>{const v=six.map(r=>r[key]).filter(x=>x!=null);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;};
// categories most above their 3-month average
const catTotals=(k,keep=()=>true)=>{const r=monthRange(y,m+k);if(!hasData(r))return null;const sk=dateKey(r.start),ek=dateKey(r.fullEnd);const map={};transactions.forEach(t=>{if(t.date>=sk&&t.date<=ek&&isTrueExpTx(t)&&keep(t)){const c=t.ledgerlyCategory||'Other';map[c]=(map[c]||0)+Math.abs(t.amount);}});return map;};
const curCats=catTotals(0)||{};
const priorCats=[-1,-2,-3].map(k=>catTotals(k,isRepeating)).filter(Boolean);
const overs=Object.entries(curCats).map(([c,v])=>{const a=priorCats.length?priorCats.reduce((s,mp)=>s+(mp[c]||0),0)/priorCats.length:0;return{cat:c,amount:v,avg:a,over:v-a,pct:a>0?(v-a)/a*100:null};}).filter(x=>x.over>0.005&&priorCats.length).sort((a,b)=>b.over-a.over).slice(0,3);
// net worth change: first snapshot of the month to the first of the next month (≈ month end), else the month's last
const sorted=[...snapshots].sort((a,b)=>a.date.localeCompare(b.date));
const mk=monthKeyOf(new Date(y,m,1)),nk=monthKeyOf(new Date(y,m+1,1));
const inMonth=sorted.filter(sn=>sn.date.slice(0,7)===mk);
const snapA=inMonth[0]||null;
const snapB=sorted.find(sn=>sn.date.slice(0,7)===nk)||(inMonth.length>1?inMonth[inMonth.length-1]:null);
// snapshots from before bank accounts were included don't have them, so leave them out of both
const noBank=sn=>sn&&sn.bankAccounts!=null?{...sn,netWorth:sn.netWorth-sn.bankAccounts,totalAssets:sn.totalAssets-sn.bankAccounts}:sn;
const uneven=!!(snapA&&snapB)&&(snapA.bankAccounts==null)!==(snapB.bankAccounts==null);
const startSnap=uneven?noBank(snapA):snapA,endSnap=uneven?noBank(snapB):snapB;
const split=startSnap&&endSnap&&['accessibleTotal','kiwisaverTotal','totalDebt'].every(f=>startSnap[f]!=null&&endSnap[f]!=null);
const other=sn=>(sn.totalAssets||0)-(sn.accessibleTotal||0)-(sn.kiwisaverTotal||0);
const nwRows=startSnap&&endSnap?[{l:'Net worth',v:endSnap.netWorth-startSnap.netWorth,bold:true},...(split?[{l:'Accessible',v:endSnap.accessibleTotal-startSnap.accessibleTotal},{l:'KiwiSaver',v:endSnap.kiwisaverTotal-startSnap.kiwisaverTotal},{l:'Other assets',v:other(endSnap)-other(startSnap)},{l:'Debt',v:-(endSnap.totalDebt-startSnap.totalDebt),note:endSnap.totalDebt<=startSnap.totalDebt?'paid down':'increased'}]:[])]:null;
const freedomAgo=startSnap&&startSnap.freedomDateYear!==undefined?startSnap.freedomDateYear:undefined;
// one suggested action
const today=parseDt(todayStr);
const soon=portions.find(p=>{if(!p.fixedUntil)return false;const d=daysBetween(today,parseDt(p.fixedUntil));return d>=0&&d<=90;});
let action;
if(soon)action={t:'Plan your refix',d:`${soon.label} comes off its fixed rate on ${soon.fixedUntil}.`};
else if(bufferTarget>0&&emergencyFund<bufferTarget)action={t:`Top up your buffer: ${fmtS(bufferTarget-emergencyFund)} short`,d:`${fmtS(emergencyFund)} of ${fmtS(bufferTarget)}.`};
else if(cur&&cur.investments<=0)action={t:`Nothing invested in ${monthName}`,d:'Even a small automatic transfer keeps the habit going.'};
else if(overs[0]&&overs[0].pct!=null&&overs[0].pct>20)action={t:`${overs[0].cat} ran ${fmtS(overs[0].over)} over your usual`,d:`${fmtS(overs[0].amount)} vs about ${fmtS(overs[0].avg)} a month.`};
else action={t:'On track. Keep going',d:'Nothing needs your attention this month.'};
const box={background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:'14px 16px',marginBottom:12};
const h={fontSize:11,color:C.t3,textTransform:'uppercase',letterSpacing:'.07em',fontWeight:700,marginBottom:10};
const signed=v=>`${v>=0?'+':'−'}${fmtS(Math.abs(v))}`;
return(
<div style={{position:'fixed',inset:0,background:C.bg,zIndex:300,display:'flex',flexDirection:'column'}}>
<div style={{flexShrink:0,background:C.bg,padding:'calc(env(safe-area-inset-top) + 12px) 16px 0'}}><div style={{maxWidth:688,margin:'0 auto'}}>
<Row mb={16}><div><div style={{fontSize:11,color:C.t4,textTransform:'uppercase',letterSpacing:'.08em'}}>Monthly review</div><div style={{fontSize:22,fontWeight:700,color:C.t1}}>{monthName} {new Date(y,m,1).getFullYear()}</div></div><button onClick={onClose} className="rb">Done</button></Row>
</div></div>
<div style={{flex:1,minHeight:0,overflowY:'auto'}}>
<div style={{maxWidth:720,margin:'0 auto',padding:'0 16px calc(env(safe-area-inset-bottom) + 60px)'}}>
<div style={{...box,background:'rgba(110,231,183,.08)',border:`1px solid rgba(110,231,183,.3)`}}><div style={{fontSize:11,color:C.green,fontWeight:700,marginBottom:4}}>THIS MONTH'S ONE THING</div><div style={{fontSize:15,fontWeight:700,color:C.t1}}>{action.t}</div><div style={{fontSize:12,color:C.t3,marginTop:3}}>{action.d}</div></div>
<div style={box}><div style={h}>Net worth change</div>
{!nwRows?<div style={{fontSize:12,color:C.t5,fontStyle:'italic'}}>Needs a snapshot from the start of {monthName} and one from its end (or the 1st of the next month).</div>:nwRows.map(r=>(
<div key={r.l} style={{display:'flex',justifyContent:'space-between',padding:'5px 0',fontSize:r.bold?14:12,fontWeight:r.bold?700:400,color:r.bold?C.t1:C.t2}}><span>{r.l}{r.note&&<span style={{fontSize:10,color:C.t4}}> · {r.note}</span>}</span><Mono color={r.v>=0?C.green:C.red} size={r.bold?14:12}>{signed(r.v)}</Mono></div>))}
{nwRows&&!split&&<div style={{fontSize:10,color:C.t5,marginTop:4}}>Older snapshots only stored net worth, so there's no breakdown yet.</div>}
</div>
<div style={box}><div style={h}>Rates</div>
<div style={{display:'grid',gridTemplateColumns:'1.4fr 1fr 1fr 1fr',gap:6,fontSize:10,color:C.t4,marginBottom:4}}><span/><span style={{textAlign:'right'}}>{MON_SHORT[((m%12)+12)%12]}</span><span style={{textAlign:'right'}}>{MON_SHORT[((m-1)%12+12)%12]}</span><span style={{textAlign:'right'}}>6-mo avg</span></div>
{RATE_DEFS.map(r=>(<div key={r.k} style={{display:'grid',gridTemplateColumns:'1.4fr 1fr 1fr 1fr',gap:6,padding:'5px 0',fontSize:12,borderTop:`1px solid ${C.border}`}}><span style={{color:C.t2}}>{r.l}</span><Mono color={C.t1} size={12}><span style={{display:'block',textAlign:'right'}}>{fmtPct(cur&&cur[r.k])}{r.k==='homeEquityRate'&&cur&&cur.homeEquityEst?<span style={{fontSize:9,color:C.t4}}> est.</span>:null}</span></Mono><span style={{textAlign:'right',color:C.t3,fontFamily:F.mono}}>{fmtPct(prev&&prev[r.k])}{r.k==='homeEquityRate'&&prev&&prev.homeEquityEst?<span style={{fontSize:9,color:C.t4}}> est.</span>:null}</span><span style={{textAlign:'right',color:C.t3,fontFamily:F.mono}}>{fmtPct(avg(r.k))}</span></div>))}
</div>
<div style={box}><div style={h}>Above your usual</div>
{!overs.length?<div style={{fontSize:12,color:C.t5,fontStyle:'italic'}}>{priorCats.length?'No category ran above its 3-month average.':'Needs a few months of history.'}</div>:overs.map(o=>(
<div key={o.cat} style={{display:'flex',justifyContent:'space-between',padding:'5px 0',fontSize:12}}><span style={{color:C.t2}}>{o.cat}</span><span><Mono color={C.red} size={12}>+{fmtS(o.over)}</Mono><span style={{fontSize:11,color:C.t4,marginLeft:6}}>{o.pct==null?'new':`+${fmtN(o.pct)}%`}</span></span></div>))}
</div>
<div style={box}><div style={h}>Freedom date</div>
<div style={{fontSize:13,color:C.t2}}>Now: <strong style={{color:C.t1}}>{freedomDateLabel(freedomPlan)??'set your age on the Net Worth tab'}</strong> · a month ago: <strong style={{color:C.t1}}>{freedomAgo===undefined?'not recorded':freedomAgo??'not reached'}</strong>
{freedomYearNow!=null&&freedomAgo!=null&&freedomAgo!==freedomYearNow&&<span style={{color:freedomYearNow<freedomAgo?C.green:C.amber}}> · {Math.abs(freedomAgo-freedomYearNow)} yr {freedomYearNow<freedomAgo?'sooner':'later'}</span>}</div>
</div>
<div style={box}><div style={h}>One thing I'll do this month</div>
<textarea className="fi" rows={3} value={review?.note||''} onChange={e=>onNote(e.target.value)} placeholder="e.g. Move $50/fortnight more into investing" style={{resize:'vertical',fontFamily:F.sans}}/>
</div>
{pastReviews.length>0&&<div style={box}><div style={h}>Past reviews</div>
{pastReviews.map(r=>{const[ry,rm]=r.month.split('-').map(Number);return(<div key={r.month} style={{padding:'6px 0',borderTop:`1px solid ${C.border}`}}><div style={{fontSize:11,color:C.t4}}>{MON_LONG[rm-1]} {ry}</div><div style={{fontSize:13,color:C.t2,marginTop:2}}>{r.note}</div></div>);})}
</div>}
</div>
</div>
</div>
);
}
// ── 12-MONTH TRENDS ────────────────────────────────────────────
function TrendsCard({transactions,kiwisaverCfg,repaymentSplits,heEstimates=[]}){
const[open,setOpen]=useState(false);
const[on,setOn]=useState({savingsRate:true,freedomRate:true,homeEquityRate:true,expenseRatio:true});
const[hover,setHover]=useState(null);
const[show100,setShow100]=useState(()=>{try{return localStorage.getItem('ft_trends100')==='1';}catch{return false;}});
const toggle100=()=>setShow100(v=>{const n=!v;try{saveLS('ft_trends100',n?'1':'0');}catch{}return n;});
const pts=useMemo(()=>{
if(!transactions.length)return[];
const earliest=transactions.reduce((a,t)=>t.date<a?t.date:a,transactions[0].date);
const t=parseDt(todayStr);const out=[];
for(let i=12;i>=0;i--){const r=monthRange(t.getFullYear(),t.getMonth()-i);if(dateKey(r.fullEnd)<earliest)continue;out.push({...ratesForRange(r,{transactions,kiwisaverCfg,repaymentSplits,homeEquityEstimates:heEstimates}),label:`${MON_SHORT[r.start.getMonth()]} ${String(r.start.getFullYear()).slice(2)}`,soFar:r.inProgress});}
return out;
},[transactions,kiwisaverCfg,repaymentSplits,heEstimates]);
if(!pts.length)return null;
const W=360,H=150,L=30,R=8,T=10,B=20;
const vals=pts.flatMap(p=>RATE_DEFS.filter(d=>on[d.k]).map(d=>p[d.k])).filter(v=>v!=null);
const yMax=Math.max(50,Math.ceil(Math.max(0,...vals,show100?100:0)/25)*25);
const x=i=>L+(pts.length>1?i/(pts.length-1):.5)*(W-L-R);
const yy=v=>T+(1-Math.min(v,yMax)/yMax)*(H-T-B);
const full=pts.filter(p=>!p.soFar).length;
// Gap between the 100% line and the Expense Ratio: one shape per month-to-month segment, split
// exactly where the line crosses 100% so each piece is all under (green) or all over (red).
const shading=[];
if(show100&&on.expenseRatio){
const y100=yy(100);
for(let i=0;i<pts.length-1;i++){
const v0=pts[i].expenseRatio,v1=pts[i+1].expenseRatio;if(v0==null||v1==null)continue;
const x0=x(i),x1=x(i+1),soFar=!!pts[i+1].soFar;
const poly=(ptsArr,over)=>shading.push({points:ptsArr.map(([a,b])=>`${a.toFixed(2)},${b.toFixed(2)}`).join(' '),over,soFar,seg:i});
if((v0-100)*(v1-100)<0){const t=(100-v0)/(v1-v0),xc=x0+t*(x1-x0);
poly([[x0,y100],[x0,yy(v0)],[xc,y100]],v0>100);poly([[xc,y100],[x1,yy(v1)],[x1,y100]],v1>100);}
else poly([[x0,y100],[x0,yy(v0)],[x1,yy(v1)],[x1,y100]],v0>100||v1>100);
}
}
const seg=(k,from,to)=>{let d='',pen=false;for(let i=from;i<=to;i++){const v=pts[i][k];if(v==null){pen=false;continue;}d+=`${pen?'L':'M'}${x(i).toFixed(1)},${yy(v).toFixed(1)} `;pen=true;}return d;};
return(
<div className="card">
<div onClick={()=>setOpen(v=>!v)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer'}}>
<div><div style={{fontSize:14,fontWeight:600}}>12-month trends</div><div style={{fontSize:11,color:C.t4,marginTop:2}}>{full} full month{full===1?'':'s'}{pts.some(p=>p.soFar)?' + this month so far':''}</div></div>
<span style={{color:C.t4,fontSize:16,transform:open?'rotate(180deg)':'none',transition:'transform .2s'}}>▾</span>
</div>
{open&&<div style={{marginTop:12}}>
<div style={{display:'flex',gap:6,flexWrap:'wrap',marginBottom:8}}>{RATE_DEFS.map(d=><button key={d.k} onClick={()=>setOn(o=>({...o,[d.k]:!o[d.k]}))} className="rb" style={{fontSize:11,padding:'4px 9px',color:on[d.k]?d.c:C.t5,borderColor:on[d.k]?d.c:C.border}}>{d.l}</button>)}
<button onClick={toggle100} className="rb" aria-pressed={show100} style={{fontSize:11,padding:'4px 9px',color:show100?C.t1:C.t5,borderColor:show100?C.t2:C.border}}>100% line</button></div>
<svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:'block'}} onMouseLeave={()=>setHover(null)} onMouseMove={e=>{const rc=e.currentTarget.getBoundingClientRect();const mx=(e.clientX-rc.left)*W/rc.width;const i=Math.round((mx-L)/((W-L-R)/Math.max(1,pts.length-1)));setHover(Math.max(0,Math.min(pts.length-1,i)));}}>
<defs>
{[['trHatchKept',C.green],['trHatchOver',C.red]].map(([id,c])=>(
<pattern key={id} id={id} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width={5} height={5} fill={c} opacity={.12}/><line x1={0} y1={0} x2={0} y2={5} stroke={c} strokeWidth={1.4} opacity={.55}/></pattern>))}
</defs>
{[0,.5,1].map(f=><g key={f}><line x1={L} x2={W-R} y1={yy(yMax*f)} y2={yy(yMax*f)} stroke={C.border}/>{!(show100&&Math.abs(yMax*f-100)<1e-9)&&<text x={L-4} y={yy(yMax*f)+3} fill={C.t5} fontSize={8} textAnchor="end">{yMax*f}%</text>}</g>)}
{shading.map((sh,i)=><polygon key={i} className="tr-gap" data-over={sh.over?'1':'0'} data-seg={sh.seg} points={sh.points} fill={`url(#${sh.over?'trHatchOver':'trHatchKept'})`} opacity={sh.soFar?.45:1}/>)}
{show100&&<g><line x1={L} x2={W-R} y1={yy(100)} y2={yy(100)} stroke={C.t2} strokeWidth={1} strokeDasharray="4 3"/><text x={L-4} y={yy(100)+3} fill={C.t2} fontSize={8} textAnchor="end">100%</text></g>}
{RATE_DEFS.filter(d=>on[d.k]).map(d=>{const lastFull=pts.length-1-(pts[pts.length-1].soFar?1:0);return(<g key={d.k}>
<path d={seg(d.k,0,lastFull)} fill="none" stroke={d.c} strokeWidth={1.75}/>
{pts[pts.length-1].soFar&&lastFull>=0&&<path d={seg(d.k,lastFull,pts.length-1)} fill="none" stroke={d.c} strokeWidth={1.75} strokeDasharray="3 3"/>}
{pts.map((p,i)=>{if(p[d.k]==null)return null;const est=d.k==='homeEquityRate'&&p.homeEquityEst;return <circle key={i} className={est?'he-est':undefined} cx={x(i)} cy={yy(p[d.k])} r={hover===i?3:est?2.4:1.8} fill={est?C.bg:d.c} stroke={est?d.c:'none'} strokeWidth={est?1.2:0}/>;})}
</g>);})}
{pts.map((p,i)=>(i===0||i===pts.length-1||i%3===0)?<text key={i} x={x(i)} y={H-6} fill={p.soFar?C.t3:C.t5} fontSize={8} textAnchor={i===0?'start':i===pts.length-1?'end':'middle'}>{p.soFar?'so far':p.label}</text>:null)}
{hover!=null&&<line x1={x(hover)} x2={x(hover)} y1={T} y2={H-B} stroke={C.t4} strokeDasharray="2 2"/>}
</svg>
{on.homeEquityRate&&pts.some(p=>p.homeEquityEst)&&<div style={{fontSize:10,color:C.t4,marginTop:4}}>○ Home Equity includes estimates where a repayment isn't stored.</div>}
{shading.length>0&&<div style={{display:'flex',gap:14,fontSize:10,color:C.t3,marginTop:4}}>
<span style={{display:'flex',alignItems:'center',gap:4}}><svg width={12} height={10}><rect width={12} height={10} fill="url(#trHatchKept)"/></svg>Gap kept</span>
<span style={{display:'flex',alignItems:'center',gap:4}}><svg width={12} height={10}><rect width={12} height={10} fill="url(#trHatchOver)"/></svg>Overspent</span>
</div>}
{hover!=null&&<div style={{background:C.border,borderRadius:10,padding:'8px 12px',marginTop:6,display:'flex',gap:14,flexWrap:'wrap',fontSize:11}}>
<div style={{minWidth:'100%',fontWeight:700,color:C.t1,fontSize:12}}>{pts[hover].label}{pts[hover].soFar?' · so far':''}</div>
{RATE_DEFS.map(d=><div key={d.k}><div style={{color:C.t3,fontSize:10}}>{d.l}</div><Mono color={d.c} size={12}>{fmtPct(pts[hover][d.k])}{d.k==='homeEquityRate'&&pts[hover].homeEquityEst?' est.':''}</Mono></div>)}
</div>}
</div>}
</div>
);
}
// ── RECURRING CHARGES ──────────────────────────────────────────
function RecurringCard({transactions,dismissed,setDismissed}){
const[open,setOpen]=useState(false);
const items=useMemo(()=>detectRecurring(transactions,dismissed),[transactions,dismissed]);
const touch=useRef({});
if(!items.length&&!dismissed.length)return null;
const total=items.reduce((s,i)=>s+i.annual,0);
const dismiss=k=>setDismissed(d=>[...d,k]);
return(
<div className="card">
<div onClick={()=>setOpen(v=>!v)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer'}}>
<div><div style={{fontSize:14,fontWeight:600}}>Recurring charges</div><div style={{fontSize:11,color:C.t4,marginTop:2}}>{items.length} active · <Mono color={C.t2} size={11}>{fmt(total)}</Mono>/yr</div></div>
<span style={{color:C.t4,fontSize:16,transform:open?'rotate(180deg)':'none',transition:'transform .2s'}}>▾</span>
</div>
{open&&<div style={{marginTop:12}}>
{items.map(it=>(
<div key={it.key} onTouchStart={e=>{touch.current[it.key]=e.touches[0].clientX;}} onTouchEnd={e=>{const x0=touch.current[it.key];if(x0!=null&&x0-e.changedTouches[0].clientX>60)dismiss(it.key);}} style={{display:'flex',alignItems:'center',gap:10,padding:'9px 0',borderTop:`1px solid ${C.border}`}}>
<div style={{flex:1,minWidth:0}}><div style={{fontSize:13,color:C.t1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{it.name}</div><div style={{fontSize:11,color:C.t4}}>{it.frequency} · {fmt(it.amount)} · last {it.lastDate}</div></div>
<Mono color={C.t2} size={12}>{fmt(it.annual)}/yr</Mono>
<button onClick={()=>dismiss(it.key)} title="Not recurring" style={{background:'none',border:'none',color:C.t5,cursor:'pointer',fontSize:16}}>×</button>
</div>))}
{dismissed.length>0&&<button onClick={()=>setDismissed([])} style={{marginTop:8,background:'none',border:'none',color:C.t4,fontSize:11,cursor:'pointer',padding:0}}>Restore {dismissed.length} hidden</button>}
<div style={{fontSize:10,color:C.t5,marginTop:6}}>Swipe left or tap × to mark something as not recurring.</div>
</div>}
</div>
);
}
// ── STRESS TESTS ───────────────────────────────────────────────
function StressTestCard({plan,emergencyFund,portions,loanCfg,transactions,entries}){
const[open,setOpen]=useState(false);
const today=parseDt(todayStr);
const hasTx=transactions.length>0;
const rentalDefault=useMemo(()=>{
const perF=hasTx?(txWindowAnnual(transactions,t=>t.ledgerlyType==='income'&&t.ledgerlyCategory==='Rental Income',91)?.annual||0)*14/365:entries.filter(e=>e.type==='income'&&e.category==='Rental Income'&&e.recur!=='One-off').reduce((s,e)=>s+periodAmt(e,14),0);
return Math.round(perF/2*100)/100;
},[transactions,entries,hasTx]);
const[inp,setInp]=useState({months:'3',rise:'2',rental:null});
const months=cfgNum(inp.months,3),rise=cfgNum(inp.rise,2),rentalLost=cfgNum(inp.rental,rentalDefault);
const r=useMemo(()=>{
const states=portions.map(p=>({p,st:portionTodayState(p,loanCfg,transactions)})).filter(x=>x.st.balance>0);
const mortgageMonthly=states.reduce((s,{st})=>s+st.repayment*PAY_FREQS[st.freq].ppy/12,0);
const nonSalaryAnnual=hasTx?(txWindowAnnual(transactions,t=>isIncomeTx(t)&&t.ledgerlyCategory!=='Salary',365)?.annual||0):entries.filter(e=>e.type==='income'&&e.category!=='Salary'&&e.recur!=='One-off').reduce((s,e)=>s+periodAmt(e,365),0);
const spendMonthly=plan.spending.annual/12;
const shortfall=spendMonthly+mortgageMonthly-nonSalaryAnnual/12;
// per-fortnight base: the last six full pay cycles, or the budget with fewer than three
const recent=recentActuals(transactions);let base;
if(recent)base={...recent,src:`last ${recent.cycles} pay cycles`};
else{const pe=e=>periodAmt(e,14);const rec=entries.filter(e=>e.recur!=='One-off');base={income:rec.filter(e=>e.type==='income').reduce((s,e)=>s+pe(e),0),trueExp:rec.filter(e=>e.type==='expense'&&!SAVINGS_CATS.has(e.category)).reduce((s,e)=>s+pe(e),0),saved:rec.filter(e=>e.type==='expense'&&SAVINGS_CATS.has(e.category)).reduce((s,e)=>s+pe(e),0),src:'budget'};}
const leftOver=base.income-base.trueExp-base.saved;
const er=base.income>0?base.trueExp/base.income*100:null;
// rate rise: every portion +rise% at its next refix, repayment recalculated to keep the end date
const extraF=states.reduce((s,{p,st})=>{const sc=buildForwardSchedule({...st,atRefix:'keepEndDate'},0,0,stressRateChanges(st,p.fixedUntil,rise));const hit=sc.find(e=>Math.abs(e.repayment-st.repayment)>0.005);return s+(hit?(hit.repayment-st.repayment)*PAY_FREQS[st.freq].ppy/26:0);},0);
const lasts=sf=>sf<=0?Infinity:emergencyFund/sf;
const allShortfall=shortfall+extraF*26/12+rentalLost*26/12;
return{mortgageMonthly,nonSalaryMonthly:nonSalaryAnnual/12,spendMonthly,shortfall,jobLasts:lasts(shortfall),base,leftOver,er,extraF,
rateER:base.income>0?(base.trueExp+extraF)/base.income*100:null,
flatLeftOver:leftOver-rentalLost,flatER:base.income-rentalLost>0?base.trueExp/(base.income-rentalLost)*100:null,
allShortfall,allLasts:lasts(allShortfall)};
},[portions,loanCfg,transactions,entries,hasTx,plan,emergencyFund,rise,rentalLost]);
const fmtMonths=v=>v===Infinity?'indefinitely':`${fmtN(Math.floor(v*10)/10)} months`;
const lbl={fontSize:10,color:C.t3,display:'block',marginBottom:4};
const box={background:C.bg,border:`1px solid ${C.border}`,borderRadius:10,padding:'10px 12px',marginBottom:8};
const ok=r.jobLasts>=months,okAll=r.allLasts>=months;
return(
<div className="card" style={{marginTop:-12}}>
<div onClick={()=>setOpen(v=>!v)} style={{display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer'}}>
<div><div style={{fontSize:13,fontWeight:700,color:C.t1}}>Stress tests</div><div style={{fontSize:11,color:C.t4,marginTop:2}}>Job loss · rate rise · flatmate leaves · all three: buffer lasts {fmtMonths(r.allLasts)}</div></div>
<span style={{color:C.t4,fontSize:16,transform:open?'rotate(180deg)':'none',transition:'transform .2s'}}>▾</span>
</div>
{open&&<div style={{borderTop:`1px solid ${C.border}`,marginTop:14,paddingTop:14}}>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:8,marginBottom:12}}>
<div><label style={lbl}>Months without salary</label><input className="fi" type="text" inputMode="decimal" value={inp.months} onFocus={e=>e.target.select()} onChange={e=>setInp(i=>({...i,months:typed(e)}))} style={{padding:'6px 10px'}}/></div>
<div><label style={lbl}>Rate rise at refix (%)</label><input className="fi" type="text" inputMode="decimal" value={inp.rise} onFocus={e=>e.target.select()} onChange={e=>setInp(i=>({...i,rise:typed(e)}))} style={{padding:'6px 10px'}}/></div>
<div><label style={lbl}>Rent lost per fortnight</label><input className="fi" type="text" inputMode="decimal" placeholder={String(rentalDefault)} value={inp.rental??''} onFocus={e=>e.target.select()} onChange={e=>setInp(i=>({...i,rental:typed(e)}))} style={{padding:'6px 10px'}}/></div>
</div>
<div style={box}><div style={{fontSize:12,fontWeight:700,color:C.t2,marginBottom:4}}>Job loss</div>
<div style={{fontSize:13,color:ok?C.green:C.red,fontWeight:600}}>Buffer lasts {fmtMonths(r.jobLasts)} vs. {fmtN(months)} months tested</div>
<div style={{fontSize:10,color:C.t4,marginTop:4,lineHeight:1.5}}>Shortfall {fmtS(Math.max(0,r.shortfall))}/mo = {fmtS(r.spendMonthly)} lifelong spending + {fmtS(r.mortgageMonthly)} mortgage − {fmtS(r.nonSalaryMonthly)} other income · emergency fund {fmtS(emergencyFund)}{emergencyFund<=0?' (mark your emergency fund in edit mode)':''}</div></div>
<div style={box}><div style={{fontSize:12,fontWeight:700,color:C.t2,marginBottom:4}}>Rates +{fmtN(rise)}% at next refix</div>
<div style={{fontSize:13,color:r.extraF>0?C.amber:C.t2,fontWeight:600}}>{r.extraF>0?`+${fmt(r.extraF)} per fortnight`:'No mortgage repayments affected'}</div>
<div style={{fontSize:10,color:C.t4,marginTop:4}}>Expense Ratio {fmtPct(r.er)} → {fmtPct(r.rateER)}</div></div>
<div style={box}><div style={{fontSize:12,fontWeight:700,color:C.t2,marginBottom:4}}>Flatmate leaves (−{fmt(rentalLost)}/fortnight)</div>
<div style={{fontSize:13,color:r.flatLeftOver<0?C.red:C.t1,fontWeight:600}}>Left over {r.flatLeftOver<0?'−':''}{fmt(Math.abs(r.flatLeftOver))} per fortnight <span style={{fontSize:11,color:C.t4,fontWeight:400}}>(now {r.leftOver<0?'−':''}{fmt(Math.abs(r.leftOver))})</span></div>
<div style={{fontSize:10,color:C.t4,marginTop:4}}>Expense Ratio {fmtPct(r.er)} → {fmtPct(r.flatER)} · based on {r.base.src}</div></div>
<div style={{...box,marginBottom:0,borderColor:okAll?'rgba(110,231,183,.35)':'rgba(251,113,133,.35)'}}><div style={{fontSize:12,fontWeight:700,color:C.t2,marginBottom:4}}>All three together</div>
<div style={{fontSize:13,color:okAll?C.green:C.red,fontWeight:600}}>Buffer lasts {fmtMonths(r.allLasts)}</div>
<div style={{fontSize:10,color:C.t4,marginTop:4}}>Shortfall {fmtS(Math.max(0,r.allShortfall))}/mo</div></div>
</div>}
</div>
);
}

// ── BANK SYNC KEY ──────────────────────────────────────────────
function SyncKeyForm({wrong,onSave,onCancel}){
const[val,setVal]=useState('');
const save=()=>{const k=val.trim();if(k)onSave(k);};
return(
<div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.6)',zIndex:400,display:'flex',alignItems:'center',justifyContent:'center',padding:16}}>
<form onSubmit={e=>{e.preventDefault();save();}} style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:20,width:'100%',maxWidth:360,fontFamily:F.sans}}>
<div style={{fontSize:14,fontWeight:700,color:C.t1,marginBottom:4}}>Bank sync key</div>
<div style={{fontSize:12,color:wrong?C.red:C.t3,marginBottom:12,lineHeight:1.5}}>{wrong?'That key was wrong. Check it and try again.':'Enter your key to sync. It stays on this device and is never included in backups.'}</div>
<input className="fi" type="password" autoFocus autoComplete="off" aria-label="Bank sync key" value={val} onChange={e=>setVal(e.target.value)} style={{marginBottom:12}}/>
<div style={{display:'flex',gap:8,justifyContent:'flex-end'}}>
<button type="button" className="rb" onClick={onCancel} style={{padding:'9px 14px',fontSize:12}}>Cancel</button>
<button type="submit" className="rb on" disabled={!val.trim()} style={{padding:'9px 14px',fontSize:12}}>Save and sync</button>
</div>
</form>
</div>
);
}

// ── APP ────────────────────────────────────────────────────────
export default function App(){
const[entries,setEntries]=useState(()=>loadLS('ft_entries',SEED));
const[headerTapCount,setHeaderTapCount]=useState(0);
const headerTapTimer=useRef(null);
const[displayPeriod,setDisplayPeriod]=useState(()=>loadLS('ft_displayPeriod',"monthly"));
const[allTime,setAllTime]=useState(false);
const[view,setView]=useState("dashboard");
const[tab,setTab]=useState(()=>loadLS('ft_tab',"income"));
const[showPastOneOffs,setShowPastOneOffs]=useState(false);
const[showIncomeSection,setShowIncomeSection]=useState(false);
const[showExpenseSection,setShowExpenseSection]=useState(false);
// Everything stored, hidden transfer legs included. Only storage, sync and "came back out" use this;
// every list, total, chart and rate uses syncedTransactions, the visible rows.
const[allTransactions,setSyncedTransactions]=useState(()=>AKAHU_ENABLED?loadLS('ft_transactions',[]):[]);
const syncedTransactions=useMemo(()=>allTransactions.filter(t=>!t.hiddenTransfer),[allTransactions]);
const allTransactionsRef=useRef(allTransactions);allTransactionsRef.current=allTransactions;
const[deletedTxIds,setDeletedTxIds]=useState(()=>loadLS('ft_deletedTxIds',[])); // never re-added by a sync
const[bankCheckIgnored,setBankCheckIgnored]=useState(()=>loadLS('ft_bankCheckIgnored',[]));
const deleteTransaction=id=>{setDeletedTxIds(prev=>prev.includes(id)?prev:[...prev,id]);setSyncedTransactions(prev=>prev.filter(x=>x.id!==id));};
const[lastSynced,setLastSynced]=useState(()=>loadLS('ft_lastSynced',null));
const[akahuBalances,setAkahuBalances]=useState(()=>AKAHU_ENABLED?loadLS('ft_akahuBalances',[]):[]);
const[akahuAccountMap,setAkahuAccountMap]=useState(()=>loadLS('ft_akahuAccountMap',{}));
const[accountSettings,setAccountSettings]=useState(()=>loadLS('ft_accountSettings',{}));
const[showAccountMap,setShowAccountMap]=useState(false);
const[syncing,setSyncing]=useState(false);
const[syncError,setSyncError]=useState(null);
const[keyPrompt,setKeyPrompt]=useState(null); // null | 'missing' | 'wrong'
const[categoryRules,setCategoryRules]=useState(()=>loadLS('ft_categoryRules',[]));
const[txSearch,setTxSearch]=useState('');
const[txCatFilter,setTxCatFilter]=useState('');
const[txLimit,setTxLimit]=useState(90);
const[txEditingId,setTxEditingId]=useState(null);
const[showRules,setShowRules]=useState(false);
const[actualsMode,setActualsMode]=useState(false);
const[actualsOffset,setActualsOffset]=useState(0);
const[monthlyReviews,setMonthlyReviews]=useState(()=>loadLS('ft_monthlyReviews',[]));
const[showReview,setShowReview]=useState(false);
const[lastBackupAt,setLastBackupAt]=useState(()=>loadLS('ft_lastBackupAt',null));
const[backupSnoozeUntil,setBackupSnoozeUntil]=useState(()=>loadLS('ft_backupReminderSnoozeUntil',null));
const[recurringDismissed,setRecurringDismissed]=useState(()=>loadLS('ft_recurringDismissed',[])); // 0 = this period so far, -1 = last full period
const importFileRef=useRef(null);
const chartsRef=useRef(null);
const chartsAnchor=useRef(null);
function captureChartsAnchor(){
if(!chartsRef.current)return;
const rect=chartsRef.current.getBoundingClientRect();
if(rect.top>window.innerHeight||rect.bottom<0){chartsAnchor.current=null;return;}
chartsAnchor.current=rect.top;
}
const[showAddForm,setShowAddForm]=useState(false);
const[form,setForm]=useState({type:"expense",label:"",category:EXPENSE_CATS[0],amount:"",recur:"Monthly",startDate:todayStr});
const[mortgageCfg,setMortgageCfg]=useState(()=>loadLS('ft_mortgageCfg',DEFAULT_MORT));
const[mortgageRateChanges,setMortgageRateChanges]=useState(()=>loadLS('ft_mortgageRateChanges',[]));
const[mortgageLumpSums,setMortgageLumpSums]=useState(()=>loadLS('ft_mortgageLumpSums',[]));
const[mortgageLoanCfg,setMortgageLoanCfg]=useState(()=>({...DEFAULT_LOAN_CFG,...loadLS('ft_mortgageLoanCfg',{})}));
const[mortgagePortions,setMortgagePortions]=useState(()=>loadLS('ft_mortgagePortions',[]));
const[assets,setAssets]=useState(()=>loadLS('ft_assets',[{id:1,label:"Home Value",value:650000},{id:2,label:"KiwiSaver",value:42000},{id:3,label:"Savings",value:15000},{id:4,label:"Investments",value:8000}]));
const[liabilities,setLiabilities]=useState(()=>loadLS('ft_liabilities',[{id:1,label:"Mortgage",value:500000},{id:2,label:"Car Loan",value:12000}]));
const[freedomMapCfg,setFreedomMapCfg]=useState(()=>loadLS('ft_freedomMapCfg',{starterBuffer:8000,bufferMonths:3,debtThreshold:6,currentAge:'',targetAge:''}));
const[kiwisaverCfg,setKiwisaverCfg]=useState(()=>({...DEFAULT_KS_CFG,...loadLS('ft_kiwisaverCfg',{})}));
const[retirementCfg,setRetirementCfg]=useState(()=>{
const stored=loadLS('ft_retirementCfg',null);
if(!stored)return{withdrawalRate:0.035,nzSuperAnnual:'',otherRetirementIncome:'',nominalReturn:'7.0',inflationRate:'2.5',taxDragPct:'1.4',accessibleContributionOverride:'',mortgageAtFI:'clear',endingCategories:DEFAULT_ENDING_CATS,useCustomTarget:false,customTarget:''};
// Existing settings are kept as-is; only add new keys. The old NZ Super amount carries over.
const next={...stored};
if(next.nzSuperAnnual===undefined)next.nzSuperAnnual=stored.nzSuperAmount!=null&&String(stored.nzSuperAmount).trim()!==''?String(stored.nzSuperAmount):'';
return next;
});
const[inflationHistory,setInflationHistory]=useState(()=>loadLS('ft_inflationHistory',{}));
const[investmentMilestones,setInvestmentMilestones]=useState(()=>loadLS('ft_investmentMilestones',[]));
const[networthSnapshots,setNetworthSnapshots]=useState(()=>loadLS('ft_networthSnapshots',[]));
const[snapshotSkipMonth,setSnapshotSkipMonth]=useState(()=>loadLS('ft_snapshotSkipMonth',null)); // this month's snapshot was deleted: don't make it again
const[budgetLimits,setBudgetLimits]=useState(()=>loadLS('ft_budgetLimits',{}));
const[budgetEditing,setBudgetEditing]=useState(false);
const[scenarioMode,setScenarioMode]=useState(false);
const[scenarioDelta,setScenarioDelta]=useState({income:0,expenses:0,incomeSign:1,expensesSign:1});
const[goals,setGoals]=useState(()=>loadLS('ft_goals',[
{id:1,name:"Emergency Fund",target:15000,saved:3200,color:C.green,linkedCategory:"Savings Goal",emoji:"🛡"},
{id:2,name:"Holiday",target:5000,saved:800,color:"#67e8f9",linkedCategory:"Savings Goal",emoji:"✈️"},
{id:3,name:"New Car",target:20000,saved:0,color:C.amber,linkedCategory:"Savings Goal",emoji:"🚗"},
]));
const[upcomingPayments,setUpcomingPayments]=useState(()=>loadLS('ft_upcomingPayments',[]));

// Auto-save to localStorage
useEffect(()=>{saveLS('ft_entries',JSON.stringify(entries));},[entries]);
useEffect(()=>{saveLS('ft_tab',JSON.stringify(tab));},[tab]);
useEffect(()=>{saveLS('ft_mortgageCfg',JSON.stringify(mortgageCfg));},[mortgageCfg]);
useEffect(()=>{saveLS('ft_mortgageRateChanges',JSON.stringify(mortgageRateChanges));},[mortgageRateChanges]);
useEffect(()=>{saveLS('ft_mortgageLumpSums',JSON.stringify(mortgageLumpSums));},[mortgageLumpSums]);
useEffect(()=>{saveLS('ft_mortgageLoanCfg',JSON.stringify(mortgageLoanCfg));},[mortgageLoanCfg]);
useEffect(()=>{saveLS('ft_mortgagePortions',JSON.stringify(mortgagePortions));},[mortgagePortions]);
useEffect(()=>{saveLS('ft_assets',JSON.stringify(assets));},[assets]);
useEffect(()=>{saveLS('ft_liabilities',JSON.stringify(liabilities));},[liabilities]);
useEffect(()=>{saveLS('ft_freedomMapCfg',JSON.stringify(freedomMapCfg));},[freedomMapCfg]);
useEffect(()=>{saveLS('ft_kiwisaverCfg',JSON.stringify(kiwisaverCfg));},[kiwisaverCfg]);
useEffect(()=>{saveLS('ft_monthlyReviews',JSON.stringify(monthlyReviews));},[monthlyReviews]);
useEffect(()=>{saveLS('ft_recurringDismissed',JSON.stringify(recurringDismissed));},[recurringDismissed]);
useEffect(()=>{if(backupSnoozeUntil)saveLS('ft_backupReminderSnoozeUntil',JSON.stringify(backupSnoozeUntil));},[backupSnoozeUntil]);
useEffect(()=>{saveLS('ft_retirementCfg',JSON.stringify(retirementCfg));},[retirementCfg]);
useEffect(()=>{saveLS('ft_inflationHistory',JSON.stringify(inflationHistory));},[inflationHistory]);
useEffect(()=>{saveLS('ft_investmentMilestones',JSON.stringify(investmentMilestones));},[investmentMilestones]);
useEffect(()=>{saveLS('ft_networthSnapshots',JSON.stringify(networthSnapshots));},[networthSnapshots]);
useEffect(()=>{if(snapshotSkipMonth)saveLS('ft_snapshotSkipMonth',JSON.stringify(snapshotSkipMonth));},[snapshotSkipMonth]);
useEffect(()=>{saveLS('ft_budgetLimits',JSON.stringify(budgetLimits));},[budgetLimits]);
useEffect(()=>{saveLS('ft_goals',JSON.stringify(goals));},[goals]);
useEffect(()=>{saveLS('ft_upcomingPayments',JSON.stringify(upcomingPayments));},[upcomingPayments]);
useEffect(()=>{saveLS('ft_displayPeriod',JSON.stringify(displayPeriod));},[displayPeriod]);
// With Akahu off these two start empty, so saving them would wipe the stored bank data.
useEffect(()=>{if(AKAHU_ENABLED)saveLS('ft_transactions',JSON.stringify(allTransactions));},[allTransactions]);
useEffect(()=>{saveLS('ft_deletedTxIds',JSON.stringify(deletedTxIds));},[deletedTxIds]);
useEffect(()=>{saveLS('ft_bankCheckIgnored',JSON.stringify(bankCheckIgnored));},[bankCheckIgnored]);
useEffect(()=>{saveLS('ft_lastSynced',JSON.stringify(lastSynced));},[lastSynced]);
useEffect(()=>{if(AKAHU_ENABLED)saveLS('ft_akahuBalances',JSON.stringify(akahuBalances));},[akahuBalances]);
useEffect(()=>{saveLS('ft_akahuAccountMap',JSON.stringify(akahuAccountMap));},[akahuAccountMap]);
useEffect(()=>{saveLS('ft_accountSettings',JSON.stringify(accountSettings));},[accountSettings]);
useEffect(()=>{saveLS('ft_categoryRules',JSON.stringify(categoryRules));},[categoryRules]);
const[storageFull,setStorageFull]=useState(false);
useEffect(()=>{const check=()=>setStorageFull(unsavedKeys.size>0);check();window.addEventListener('ledgerly-storage',check);return()=>window.removeEventListener('ledgerly-storage',check);},[]);
useEffect(()=>{window.scrollTo(0,0);},[view]);
useEffect(()=>{
const check=()=>{if(document.visibilityState==='visible'&&dateKey(new Date())!==todayStr)window.location.reload();};
document.addEventListener('visibilitychange',check);
const id=setInterval(check,60000);
return()=>{document.removeEventListener('visibilitychange',check);clearInterval(id);};
},[]);
useLayoutEffect(()=>{
if(chartsAnchor.current==null||!chartsRef.current)return;
const newTop=chartsRef.current.getBoundingClientRect().top;
const delta=newTop-chartsAnchor.current;
if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'});
chartsAnchor.current=null;
},[displayPeriod,allTime,actualsMode]);
useEffect(()=>{const params=new URLSearchParams(window.location.search);if(params.get('akahu')==='enable'){saveLS('ft_akahu_enabled','true');window.location.href=window.location.pathname;}if(params.get('akahu')==='disable'){if(AKAHU_ENABLED&&!confirmAkahuOff()){window.history.replaceState(null,'',window.location.pathname);return;}localStorage.removeItem('ft_akahu_enabled');window.location.href=window.location.pathname;}},[]);
useEffect(()=>{if(!AKAHU_ENABLED)return;if(!lastSynced){handleSync();return;}const hoursSinceSync=(Date.now()-new Date(lastSynced).getTime())/(1000*60*60);if(hoursSinceSync>=6){handleSync();}},[]);
// The one-off transaction migrations below wait until Akahu is on; run on the empty list they would
// mark themselves done without touching the stored transactions.
useEffect(()=>{if(!AKAHU_ENABLED||localStorage.getItem('ft_migration_interestcredit'))return;saveLS('ft_migration_interestcredit','1');const patterns=['GROSS CR INTEREST','INTEREST CREDIT','CR INTEREST'];setSyncedTransactions(prev=>prev.map(t=>{const desc=(t.description||'').toUpperCase();if(patterns.some(p=>desc.includes(p))){return{...t,amount:Math.abs(t.amount),ledgerlyType:'income',ledgerlyCategory:'Investment Returns',needsReview:false};}return t;}));},[]);
useEffect(()=>{setSyncedTransactions(prev=>prev.map(t=>t.ledgerlyCategory==='Food'||t.ledgerlyCategory==='Food & Drink'?{...t,ledgerlyCategory:'Groceries'}:t));},[]);
useEffect(()=>{setEntries(prev=>prev.map(e=>e.category==='Food'?{...e,category:'Groceries'}:e));},[]);
useEffect(()=>{setSyncedTransactions(prev=>prev.map(t=>t.ledgerlyCategory==='Dining Out'?{...t,ledgerlyCategory:'Eating & Drinking Out'}:t));setEntries(prev=>prev.map(e=>e.category==='Dining Out'?{...e,category:'Eating & Drinking Out'}:e));},[]);
useEffect(()=>{
if(!AKAHU_ENABLED||localStorage.getItem('ft_migration_debtrepay'))return;
const liabilityAccountIds=new Set(liabilities.filter(l=>l.akahuAccountId).map(l=>l.akahuAccountId));
setSyncedTransactions(prev=>{
const migrated=prev.map(t=>liabilityAccountIds.has(t.account)&&t.amount>0&&t.ledgerlyType==='income'?{...t,ledgerlyCategory:'Debt Repayment',ledgerlyType:'expense',isDebtRepayment:true,needsReview:false}:t);
const removeIds=new Set();
migrated.forEach(a=>{
if(!a.isDebtRepayment)return;
migrated.forEach(b=>{
if(a.id===b.id||removeIds.has(b.id))return;
const absAmountMatch=Math.abs(a.amount)===Math.abs(b.amount);
const oppositeSign=(a.amount>0&&b.amount<0)||(a.amount<0&&b.amount>0);
const differentAccount=b.account!==a.account;
const timeDiff=Math.abs(new Date(a.timestamp||a.date)-new Date(b.timestamp||b.date));
const withinTimeWindow=timeDiff<=5*60*1000;
if(absAmountMatch&&oppositeSign&&differentAccount&&withinTimeWindow)removeIds.add(b.id);
});
});
return migrated.filter(t=>!removeIds.has(t.id));
});
saveLS('ft_migration_debtrepay','true');
},[]);
// One-off: early rows took the UTC date. Use the local date of the bank's timestamp, as syncs do now.
useEffect(()=>{
if(!AKAHU_ENABLED||localStorage.getItem('ft_migration_localdates'))return;
saveLS('ft_migration_localdates','1');
setSyncedTransactions(prev=>prev.map(t=>{const d=t.timestamp?localDateFromTimestamp(t.timestamp):null;return d&&d!==t.date?{...t,date:d}:t;}));
},[]);
// Diagnostic for the 3 Dec 2026 sinking-fund mortgage repayments (see console).
useEffect(()=>{const rows=diagnoseLoanRepayments(syncedTransactions,akahuAccountMap,'2026-12-03');if(rows&&rows.length){console.groupCollapsed(`[diagnostic] 3 Dec 2026 loan repayments: ${rows.length}`);rows.forEach(r=>{console.log('repayment',r.repayment);console.log('payout',r.payout);console.log('old matcher:',r.reasons.join('; '));});console.groupEnd();}},[]);
// One-off: pair sinking-fund payouts with the loan repayments they made.
useEffect(()=>{
if(!AKAHU_ENABLED||localStorage.getItem('ft_migration_sinkingloanpair'))return;
saveLS('ft_migration_sinkingloanpair','1');
setSyncedTransactions(prev=>{const links=matchSinkingLoanPairs(prev);console.log(`[migration] sinkingloanpair: linked ${links.length} repayment${links.length===1?'':'s'} to sinking-fund payouts`);return applySinkingLoanLinks(prev,links);});
},[]);
// One-off: transfers whose legs arrived in different syncs were never paired. Hide plain legs now.
useEffect(()=>{
if(!AKAHU_ENABLED||localStorage.getItem('ft_migration_crosssyncpair'))return;
saveLS('ft_migration_crosssyncpair','1');
setSyncedTransactions(prev=>{
const pairs=findTransferPairs(prev,akahuAccountMap);
const next=applyTransferPairs(prev,pairs,()=>true);
console.log(`[migration] crosssyncpair: hid ${next.filter(t=>t.hiddenTransfer).length} transfer legs`);
return next;
});
},[]);

useEffect(()=>{
if(localStorage.getItem('ft_migration_mortgageportions'))return;
saveLS('ft_migration_mortgageportions','1');
if(mortgagePortions.length===0&&mortgageCfg.principal){
setMortgagePortions([{
id:1,
label:'Portion 1',
principal:mortgageCfg.principal,
annualRate:mortgageCfg.annualRate,
fixedUntil:mortgageCfg.fixedUntil||'',
rateChanges:mortgageRateChanges||[],
lumpSums:mortgageLumpSums||[],
}]);
setMortgageLoanCfg(prev=>({...prev,startDate:mortgageCfg.startDate||prev.startDate,termYears:mortgageCfg.termYears||prev.termYears}));
}
},[]);
useEffect(()=>{
if(localStorage.getItem('ft_migration_unlinkmortgage'))return;
saveLS('ft_migration_unlinkmortgage','1');
setLiabilities(prev=>prev.map(l=>{if(!l.linkMortgage)return l;const{linkMortgage,...rest}=l;return rest;}));
},[]);
// Rate changes and lump sums used month offsets from loan start; store them as dates instead.
useEffect(()=>{
if(localStorage.getItem('ft_migration_mortgagedates'))return;
saveLS('ft_migration_mortgagedates','1');
const legacyStart=mortgagePortions.length===0&&mortgageCfg.principal&&mortgageCfg.startDate?mortgageCfg.startDate:null;
const start=parseDt(legacyStart||mortgageLoanCfg.startDate||DEFAULT_LOAN_CFG.startDate);
const toDated=ev=>{if(!ev||ev.date)return ev;const{month,...rest}=ev;return{...rest,date:dateKey(mortgageEventDate({month},start))};};
setMortgagePortions(prev=>prev.map(p=>({...p,rateChanges:(p.rateChanges||[]).map(toDated),lumpSums:(p.lumpSums||[]).map(toDated)})));
},[]);
// Flag KiwiSaver assets (locked until NZ Super age) from their label, once.
useEffect(()=>{
if(localStorage.getItem('ft_migration_kiwisaverflag'))return;
saveLS('ft_migration_kiwisaverflag','1');
setAssets(prev=>prev.map(a=>a.isKiwiSaver===undefined&&/kiwi\s*saver/i.test(a.label||'')?{...a,isKiwiSaver:true}:a));
},[]);

// Fetch transactions (from startKey, or everything) and balances, checked. Returns null when the key was
// refused and the form is showing. Throws a SyncReplyError with a reason that can be shown.
async function fetchBank(startKey){
const apiKey=localStorage.getItem(API_KEY_LS);
if(!apiKey){setKeyPrompt('missing');return null;}
if(!/^[\x20-\x7e]+$/.test(apiKey)){setKeyPrompt('wrong');return null;} // can't be sent as a header
const[txRes,balRes]=await Promise.all([
fetch(`/.netlify/functions/akahu-transactions${startKey?`?start=${startKey}`:''}`,{headers:{'x-ledgerly-key':apiKey}}),
fetch('/.netlify/functions/akahu-balances',{headers:{'x-ledgerly-key':apiKey}}),
]).catch(()=>{throw new SyncReplyError("couldn't reach the server");});
if(txRes.status===401||balRes.status===401){setKeyPrompt('wrong');return null;}
if(txRes.status===429||balRes.status===429){
const nextAvailable=lastSynced?new Date(new Date(lastSynced).getTime()+60*60*1000):null;
const timeStr=nextAvailable?nextAvailable.toLocaleTimeString('en-NZ',{hour:'2-digit',minute:'2-digit'}):'soon';
const err=new SyncReplyError('rate limited');err.full=`Rate limited — next sync available at ${timeStr}`;throw err;
}
const txData=await readSyncReply(txRes,'transactions');
const balData=await readSyncReply(balRes,'balances');
if(balData.items.length===0)throw new SyncReplyError('no account balances came back');
return{txData,balData};
}
const syncErrorText=err=>err.full||`Sync failed: ${err instanceof SyncReplyError?err.message.replace(/\.$/,''):'something went wrong'}. Nothing was changed.`;
// Check against bank: fetch from a date and compare. Nothing is stored here.
async function checkAgainstBank(startKey){
const bank=await fetchBank(addDaysKey(startKey,-MATCH_DAYS-1));if(!bank)return null;
const accMap=migratedIdMap(bank.balData.items),txMap=migratedIdMap(bank.txData.items);
const liabilitiesNow=liabilities.map(l=>remapAccountLinks(l,accMap));
const updatedAccountMap=buildUpdatedAccountMap(remapAccountKeys(akahuAccountMap,accMap),bank.balData.items,liabilitiesNow,remapAccountKeys(accountSettings,accMap));
const liabilityAccountIds=new Set(liabilitiesNow.filter(l=>l.akahuAccountId&&!updatedAccountMap[l.akahuAccountId]?.hasRule).map(l=>l.akahuAccountId));
return compareWithBank(remapTxRows(allTransactionsRef.current,{},accMap),bank.txData.items,{startKey,updatedAccountMap,liabilityAccountIds,categoryRules,deletedIds:deletedTxIds.map(id=>txMap[id]||id)});
}
// Rows chosen from the check. They keep the bank's id, so a sync can't add them twice, and don't mark bills as paid.
function addCheckedRows(rows){
const ids=new Set(rows.map(t=>t.id));
setDeletedTxIds(prev=>prev.filter(id=>!ids.has(id)));
setSyncedTransactions(prev=>{const have=new Set(prev.map(t=>t.id));return[...prev,...rows.filter(t=>!have.has(t.id))];});
}
// Once: fetch the loans' repayments from when they started, to fill gaps in the history. Retries next sync if it fails.
async function fetchLoanHistory(portions){
if(localStorage.getItem('ft_migration_loanhistory'))return;
const accounts=portions.map(p=>p.akahuAccountId).filter(Boolean);if(!accounts.length||!mortgageLoanCfg.startDate)return;
try{
const res=await fetch(`/.netlify/functions/akahu-transactions?start=${addDaysKey(mortgageLoanCfg.startDate,-1)}`,{headers:{'x-ledgerly-key':localStorage.getItem(API_KEY_LS)}});
const{items}=await readSyncReply(res,'transactions');
const mine=new Set(items.filter(t=>accounts.includes(t.account)).map(t=>t.id));
setSyncedTransactions(prev=>addLoanHistory(prev,items,accounts));
setDeletedTxIds(prev=>prev.filter(id=>!mine.has(id)));
saveLS('ft_migration_loanhistory','1');
}catch(err){console.error('Loan history not fetched, will try again:',err);}
}
async function handleSync(){
if(!AKAHU_ENABLED)return;
if(!localStorage.getItem(API_KEY_LS)){setKeyPrompt('missing');return;}
setSyncing(true);
const syncStart=Date.now();
try{
const mostRecent=allTransactions.length?allTransactions.reduce((latest,t)=>t.date>latest?t.date:latest,'2000-01-01'):null;
// One day more than is reconciled, so the first reconciled day is always complete.
const bank=await fetchBank(mostRecent?addDaysKey(mostRecent,-LOOKBACK_DAYS-1):null);
if(!bank)return;
const{txData,balData}=bank; // both checked before any state changes: a sync applies in full or not at all
// Ids that changed when a bank moved to official open banking: move everything stored to the new ones first.
const accMap=migratedIdMap(balData.items),txMap=migratedIdMap(txData.items);const relink=o=>remapAccountLinks(o,accMap);
const settingsNow=remapAccountKeys(accountSettings,accMap),liabilitiesNow=liabilities.map(relink),deletedNow=deletedTxIds.map(id=>txMap[id]||id);
const updatedAccountMap=buildUpdatedAccountMap(remapAccountKeys(akahuAccountMap,accMap),balData.items,liabilitiesNow,settingsNow);
const liabilityAccountIds=new Set(liabilitiesNow.filter(l=>l.akahuAccountId&&!updatedAccountMap[l.akahuAccountId]?.hasRule).map(l=>l.akahuAccountId));
const synced=applySync(remapTxRows(allTransactionsRef.current,txMap,accMap),txData.items,{updatedAccountMap,liabilityAccountIds,categoryRules,deletedIds:deletedNow});
if(Object.keys(accMap).length)setAccountSettings(prev=>remapAccountKeys(prev,accMap));
if(Object.keys(txMap).length){const moveIds=prev=>[...new Set(prev.map(id=>txMap[id]||id))];setDeletedTxIds(moveIds);setBankCheckIgnored(moveIds);}
setAkahuBalances(balData.items.map(({migratedFrom,...b})=>b));
setAkahuAccountMap(updatedAccountMap);
setGoals(prev=>prev.map(relink).map(g=>{if(!g.akahuAccountId)return g;const bal=(balData.items||[]).find(a=>a.id===g.akahuAccountId);if(!bal||bal.balance==null)return g;return{...g,saved:Math.max(0,bal.balance)};}));
setUpcomingPayments(prev=>prev.map(relink).map(p=>{if(!p.akahuAccountId)return p;const bal=(balData.items||[]).find(a=>a.id===p.akahuAccountId);if(!bal||bal.balance==null)return p;return{...p,saved:Math.max(0,bal.balance)};}));
setAssets(prev=>prev.map(relink).map(a=>{if(!a.akahuAccountId)return a;const bal=(balData.items||[]).find(b=>b.id===a.akahuAccountId);if(!bal||bal.balance==null)return a;return{...a,value:Math.max(0,bal.balance)};}));
setLiabilities(prev=>prev.map(relink).map(l=>{if(!l.akahuAccountId)return l;const bal=(balData.items||[]).find(b=>b.id===l.akahuAccountId);if(!bal||bal.balance==null)return l;return{...l,value:Math.abs(bal.balance)};}));
setMortgagePortions(prev=>prev.map(relink).map(p=>{let next=p;if(p.akahuAccountId){const bal=(balData.items||[]).find(a=>a.id===p.akahuAccountId);if(bal&&bal.balance!=null)next={...next,liveBalance:Math.abs(bal.balance)};}if((p.offsetAccountIds||[]).length)next={...next,offsetLiveBalance:offsetBalanceOf({offsetAccountIds:p.offsetAccountIds},balData.items||[])};return next;}));
setSyncedTransactions(synced.transactions);
setUpcomingPayments(prev=>markBillsPaid(prev,synced.added));
setLastSynced(new Date().toISOString());
setSyncError(null);
saveLS('ft_init','true');
await fetchLoanHistory(mortgagePortions.map(relink));
}catch(err){
console.error('Sync failed:',err);
setSyncError(syncErrorText(err));
}finally{
const elapsed=Date.now()-syncStart;
if(elapsed<600)await new Promise(res=>setTimeout(res,600-elapsed));
setSyncing(false);
}
}
const filteredTransactionCount=useMemo(()=>syncedTransactions.filter(t=>{if(t.linkedPayoutId)return false;const matchSearch=!txSearch||(t.merchant||t.description||'').toLowerCase().includes(txSearch.toLowerCase());const matchCat=!txCatFilter||t.ledgerlyCategory===txCatFilter;return matchSearch&&matchCat;}).length,[syncedTransactions,txSearch,txCatFilter]);
const displayedTransactions=useMemo(()=>[...syncedTransactions].filter(t=>{if(t.linkedPayoutId)return false;const matchSearch=!txSearch||(t.merchant||t.description||'').toLowerCase().includes(txSearch.toLowerCase());const matchCat=!txCatFilter||t.ledgerlyCategory===txCatFilter;return matchSearch&&matchCat;}).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,txLimit),[syncedTransactions,txSearch,txCatFilter,txLimit]);

// Auto monthly net worth snapshot
useEffect(()=>{
const thisMonth=todayStr.slice(0,7);
if(snapshotSkipMonth===thisMonth||networthSnapshots.some(s=>s.date.slice(0,7)===thisMonth))return;
const bankTotal=sumBalances(unlinkedBankAccounts(akahuBalances,akahuAccountMap,assets,liabilities));
const totalA=assets.reduce((s,a)=>s+num(a.value),0)+bankTotal;
const totalL=liabilities.reduce((s,l)=>s+num(l.value),0);
setNetworthSnapshots(prev=>[...prev,{id:Date.now(),date:todayStr,netWorth:totalA-totalL,totalAssets:totalA,bankAccounts:bankTotal,totalLiabs:totalL,accessibleTotal:accessibleTotalOf(assets),kiwisaverTotal:kiwisaverTotalOf(assets),totalDebt:totalL,freedomDateYear:freedomPlan.ready?freedomPlan.freedomYear:undefined,auto:true}].sort((a,b)=>a.date.localeCompare(b.date)));
},[assets,liabilities,networthSnapshots]);

const pDays=PERIODS.find(p=>p.key===displayPeriod).days;
const{totalIncome,totalExpenses}=useMemo(()=>{let inc=0,exp=0;entries.forEach(e=>{if(e.recur!=="One-off"){const a=periodAmt(e,pDays);if(e.type==="income")inc+=a;else exp+=a;}});return{totalIncome:inc,totalExpenses:exp};},[entries,pDays]);
const balance=totalIncome-totalExpenses;
const trueExpenses=useMemo(()=>entries.filter(e=>e.type==="expense"&&e.recur!=="One-off"&&!SAVINGS_CATS.has(e.category)).reduce((s,e)=>s+periodAmt(e,pDays),0),[entries,pDays]);
const savingsTotal=useMemo(()=>entries.filter(e=>e.type==="expense"&&e.recur!=="One-off"&&SAVINGS_CATS.has(e.category)&&!INVEST_CATS.has(e.category)).reduce((s,e)=>s+periodAmt(e,pDays),0),[entries,pDays]);
const freedomTotal=useMemo(()=>entries.filter(e=>e.type==="expense"&&e.recur!=="One-off"&&INVEST_CATS.has(e.category)).reduce((s,e)=>s+periodAmt(e,pDays),0),[entries,pDays]);
const scenarioIncome=totalIncome+(scenarioDelta.income||0)*scenarioDelta.incomeSign;
const scenarioExpenses=totalExpenses+(scenarioDelta.expenses||0)*scenarioDelta.expensesSign;
const scenarioBalance=scenarioIncome-scenarioExpenses;
const scenarioPWord=PWORD[displayPeriod];
const displayIncome=scenarioMode?scenarioIncome:totalIncome;
const displayTrueExp=scenarioMode?trueExpenses+(scenarioDelta.expenses||0)*scenarioDelta.expensesSign:trueExpenses;
const expByCategory=useMemo(()=>{const map={};entries.filter(e=>e.type==="expense"&&e.recur!=="One-off").forEach(e=>{map[e.category]=(map[e.category]||0)+periodAmt(e,pDays);});return Object.entries(map).sort((a,b)=>b[1]-a[1]);},[entries,pDays]);
const incByCategory=useMemo(()=>{const map={};entries.filter(e=>e.type==="income"&&e.recur!=="One-off").forEach(e=>{map[e.category]=(map[e.category]||0)+periodAmt(e,pDays);});return Object.entries(map).sort((a,b)=>b[1]-a[1]);},[entries,pDays]);
const ksBudget=useMemo(()=>ksForPeriod(kiwisaverCfg,{pDays}),[kiwisaverCfg,pDays]);
const grossedIncome=totalIncome+ksBudget.total;
const savingsRate=useMemo(()=>savingsRateOf({savings:savingsTotal,income:totalIncome})??0,[savingsTotal,totalIncome]);
const freedomRate=useMemo(()=>freedomRateOf({investments:freedomTotal,kiwisaver:ksBudget.total,income:totalIncome})??0,[freedomTotal,ksBudget,totalIncome]);
const periodRange=useMemo(()=>getPeriodRange(displayPeriod,actualsMode?actualsOffset:0),[displayPeriod,actualsMode,actualsOffset]);
const periodTransactions=useMemo(()=>actualsMode?getTransactionsForPeriod(syncedTransactions,periodRange):[],[actualsMode,syncedTransactions,periodRange]);
// Actuals figures come from ratesForRange, the same function the review and trends use.
const actualRates=useMemo(()=>actualsMode?ratesForRange(periodRange,{transactions:syncedTransactions,kiwisaverCfg}):null,[actualsMode,periodRange,syncedTransactions,kiwisaverCfg]);
const actualIncome=actualRates?actualRates.income:0;
const actualTrueExp=actualRates?actualRates.trueExpenses:0;
const actualSavingsAmt=actualRates?actualRates.savings:0;
const actualFreedomAmt=actualRates?actualRates.investments:0;
const savingsBackOut=useMemo(()=>actualsMode?savingsWithdrawn(allTransactions,periodRange,akahuAccountMap):0,[actualsMode,allTransactions,periodRange,akahuAccountMap]);
const actualExpenses=actualTrueExp+actualSavingsAmt+actualFreedomAmt;
const ksActual=useMemo(()=>ksForPeriod(kiwisaverCfg,{actuals:true,txs:periodTransactions}),[kiwisaverCfg,periodTransactions]);
const actualSavingsRate=actualRates?.savingsRate??0;
const actualFreedomRate=actualRates?.freedomRate??0;
const actualByCategory=useMemo(()=>{const map={};periodTransactions.filter(t=>t.ledgerlyType==='expense'&&!t.isSinkingFundPayout&&t.fundedFromTreat!=='sinking').forEach(t=>{const c=t.ledgerlyCategory||'Other';map[c]=(map[c]||0)+Math.abs(t.amount);});return Object.entries(map).sort((a,b)=>b[1]-a[1]);},[periodTransactions]);
const actualIncByCategory=useMemo(()=>{const map={};periodTransactions.filter(t=>isIncomeTx(t)).forEach(t=>{const c=t.ledgerlyCategory||'Other Income';map[c]=(map[c]||0)+Math.abs(t.amount);});return Object.entries(map).sort((a,b)=>b[1]-a[1]);},[periodTransactions]);
const hasActualData=periodTransactions.length>0;
// Pace: spend so far vs the last 3 full periods at the same day (shared with the daily chart's projection).
const pace=useMemo(()=>{
if(!actualsMode||actualsOffset!==0||!['weekly','fortnightly','monthly'].includes(displayPeriod))return null;
const pr=projectPeriodSpend(syncedTransactions,displayPeriod,isTrueExpTx);
if(!pr||!pr.periods)return null;
// Same rows as Left over: spending, savings and investments.
const all=projectPeriodSpend(syncedTransactions,displayPeriod,t=>isTrueExpTx(t)||isSavingsRow(t));
const due=incomeStillDue(entries,syncedTransactions,pr.range);
const spent=pr.spent,usual=pr.usual;
const color=spent<=usual*1.05?C.green:spent<=usual*1.2?C.amber:C.red;
return{day:pr.d,length:pr.length,spent,usual,restAvg:pr.restAvg,color,periods:pr.periods,projected:pr.projected,due,projectedLeftOver:actualIncome-actualExpenses-(all?all.restAvg:0)+due.reduce((s,d)=>s+d.amount,0)};
},[actualsMode,actualsOffset,displayPeriod,periodRange,syncedTransactions,entries,actualExpenses,actualIncome]);
// Monthly view with fortnightly pay: flag months with three paydays.
const threePayMonth=useMemo(()=>{
if(displayPeriod!=='monthly')return false;
const r=periodRange;
const startKey=dateKey(r.start),endKey=dateKey(r.fullEnd);
const salaryTxs=syncedTransactions.filter(t=>isSalaryTx(t)&&t.date>=startKey&&t.date<=endKey).length;
if(salaryTxs>=3)return true;
const fortnightlyPay=entries.some(e=>e.type==='income'&&e.category==='Salary'&&e.recur==='Fortnightly');
return fortnightlyPay&&cyclePaydaysInMonth(r.start.getFullYear(),r.start.getMonth())>=3;
},[displayPeriod,periodRange,syncedTransactions,entries]);
const isEstimate=actualsMode&&!hasActualData;
const displayIncomeFigure=actualsMode&&hasActualData?actualIncome:(scenarioMode?scenarioIncome:totalIncome);
const displayExpensesFigure=actualsMode&&hasActualData?actualExpenses:(scenarioMode?scenarioExpenses:totalExpenses);
const displayBalance=actualsMode&&hasActualData?actualIncome-actualExpenses:(scenarioMode?scenarioBalance:balance);
const displaySavingsRate=actualsMode&&hasActualData?actualSavingsRate:savingsRate;
const displayFreedomRate=actualsMode&&hasActualData?actualFreedomRate:freedomRate;
const repaymentHistory=useMemo(()=>loanRepaymentHistory(mortgagePortions,mortgageLoanCfg,syncedTransactions,akahuBalances),[mortgagePortions,mortgageLoanCfg,syncedTransactions,akahuBalances]);
const repaymentSplits=useMemo(()=>repaymentHistory.filter(r=>!r.est),[repaymentHistory]);
const heEstimates=useMemo(()=>repaymentHistory.filter(r=>r.est),[repaymentHistory]);
const periodRepayments=useMemo(()=>{const start=dateKey(periodRange.start),end=dateKey(periodRange.end);return repaymentHistory.filter(r=>r.date>=start&&r.date<=end);},[repaymentHistory,periodRange]);
const actualHomeEquity=periodRepayments.reduce((s,r)=>s+r.principal,0);
const budgetHomeEquity=useMemo(()=>mortgagePortions.reduce((s,p)=>{const st=portionTodayState(p,mortgageLoanCfg,syncedTransactions,akahuBalances);if(!st.balance||!st.repayment)return s;return s+Math.max(0,repaymentPerPeriod(st.repayment,st.freq,displayPeriod)-st.balance*(st.currentRate/100)/365*pDays);},0),[mortgagePortions,mortgageLoanCfg,syncedTransactions,akahuBalances,displayPeriod,pDays]);
const displayHomeEquity=actualsMode&&hasActualData?actualHomeEquity:budgetHomeEquity;
const noRepaymentsMatched=actualsMode&&hasActualData&&mortgagePortions.length>0&&!periodRepayments.length;
const homeEquityIsEst=actualsMode&&hasActualData&&periodRepayments.some(r=>r.est);
const reviewDate=(()=>{const t=parseDt(todayStr);return new Date(t.getFullYear(),t.getMonth()-1,1);})();
const reviewKey=monthKeyOf(reviewDate);
const reviewEntry=monthlyReviews.find(r=>r.month===reviewKey);
const openReview=()=>{setMonthlyReviews(prev=>prev.some(r=>r.month===reviewKey)?prev.map(r=>r.month===reviewKey&&!r.openedAt?{...r,openedAt:new Date().toISOString()}:r):[...prev,{month:reviewKey,openedAt:new Date().toISOString(),note:''}]);setShowReview(true);};
const setReviewNote=note=>setMonthlyReviews(prev=>prev.map(r=>r.month===reviewKey?{...r,note}:r));
const emergencyFundTotalApp=assets.filter(a=>a.isEmergencyFund).reduce((s,a)=>s+num(a.value),0);
const recentApp=useMemo(()=>recentActuals(syncedTransactions),[syncedTransactions]);
const bufferTargetApp=(recentApp?recentApp.trueExp*PER_MONTH:entries.filter(e=>e.type==='expense'&&e.recur!=='One-off'&&!SAVINGS_CATS.has(e.category)).reduce((s,e)=>s+periodAmt(e,30.44),0))*(Number(freedomMapCfg.bufferMonths)||3);
const backupAgeDays=lastBackupAt?Math.floor((Date.now()-new Date(lastBackupAt).getTime())/DAY_MS):null;
const showBackupBanner=(backupAgeDays==null||backupAgeDays>30)&&!(backupSnoozeUntil&&Date.now()<new Date(backupSnoozeUntil).getTime());
const freedomPlan=useMemo(()=>buildFreedomPlan({assets,entries,transactions:syncedTransactions,freedomMapCfg,retirementCfg,kiwisaverCfg,mortgagePortions,mortgageLoanCfg,akahuBalances,upcomingPayments,accountMap:akahuAccountMap}),[assets,entries,syncedTransactions,freedomMapCfg,retirementCfg,kiwisaverCfg,mortgagePortions,mortgageLoanCfg,akahuBalances,upcomingPayments,akahuAccountMap]);
const homeEquityBase=actualsMode&&hasActualData?actualIncome:totalIncome;
const displayHomeEquityRate=homeEquityBase>0?displayHomeEquity/homeEquityBase*100:0;
const combinedExpCategories=useMemo(()=>{const all=new Set([...expByCategory.map(([c])=>c),...actualByCategory.map(([c])=>c)]);return[...all].map(c=>({cat:c,budgetAmt:expByCategory.find(([x])=>x===c)?.[1]||0,actualAmt:actualByCategory.find(([x])=>x===c)?.[1]||0})).sort((a,b)=>b.actualAmt-a.actualAmt||b.budgetAmt-a.budgetAmt);},[expByCategory,actualByCategory]);
const combinedIncCategories=useMemo(()=>{const all=new Set([...incByCategory.map(([c])=>c),...actualIncByCategory.map(([c])=>c)]);return[...all].map(c=>({cat:c,budgetAmt:incByCategory.find(([x])=>x===c)?.[1]||0,actualAmt:actualIncByCategory.find(([x])=>x===c)?.[1]||0})).sort((a,b)=>b.actualAmt-a.actualAmt||b.budgetAmt-a.budgetAmt);},[incByCategory,actualIncByCategory]);
const displayKs=actualsMode&&hasActualData?ksActual:ksBudget;
// Expense Ratio is cash-based on take-home income; KiwiSaver only feeds Freedom Rate.
const displayFreedomAmt=actualsMode&&hasActualData?actualFreedomAmt:freedomTotal;
const displayRatioIncome=actualsMode&&hasActualData?actualIncome:displayIncome;
const displayRatio=displayRatioIncome>0?(actualsMode&&hasActualData?actualTrueExp:displayTrueExp)/displayRatioIncome*100:0;
const displaySavingsRatio=displayRatioIncome>0?(actualsMode&&hasActualData?actualSavingsAmt:savingsTotal)/displayRatioIncome*100:0;
const displayFreedomRatio=displayRatioIncome>0?displayFreedomAmt/displayRatioIncome*100:0;
const displayRatioExpAmt=actualsMode&&hasActualData?actualTrueExp:displayTrueExp;
const displayRatioSavAmt=actualsMode&&hasActualData?actualSavingsAmt:savingsTotal;
const displayLeftOver=displayRatioIncome-displayRatioExpAmt-displayRatioSavAmt-displayFreedomAmt;
const displayLeftOverPct=displayRatioIncome>0?displayLeftOver/displayRatioIncome*100:0;
const displayStatusColor=displayRatio<=60?C.green:displayRatio<=75?C.amber:C.red;
const displayStatusLabel=displayRatio<=60?"Healthy":displayRatio<=75?"Watch":"Over-stretched";
// Net Balance: green at or above zero, amber if short by under 5% of the period's income, red beyond.
const balanceTone=displayBalance>=0?"good":Math.abs(displayBalance)<0.05*Math.max(0,displayIncomeFigure)?"warn":"bad";
const periodLabel=PERIODS.find(p=>p.key===displayPeriod).label;
const handleDelete=id=>setEntries(prev=>prev.filter(e=>e.id!==id));
const handleEdit=updated=>setEntries(prev=>prev.map(e=>e.id===updated.id?updated:e));
const handleAdd=()=>{if(!form.label||!form.amount||isNaN(Number(form.amount)))return;setEntries(prev=>[...prev,{id:Date.now(),type:form.type,label:form.label,category:form.category,amount:Math.abs(Number(form.amount)),recur:form.recur,startDate:form.startDate,...(form.recur==="Variable"?{actuals:[]}:{})}]);setForm(f=>({...f,label:"",amount:""}));};
function exportData(){
const data={};
Object.keys(localStorage).filter(k=>k.startsWith('ft_')).forEach(k=>{data[k]=localStorage.getItem(k);});
unsavedKeys.forEach((v,k)=>{if(k.startsWith('ft_'))data[k]=v;});
const backup={app:'Ledgerly',backupVersion:1,exportedAt:new Date().toISOString(),data};
const blob=new Blob([JSON.stringify(backup)],{type:'application/json'});
const url=URL.createObjectURL(blob);
const a=document.createElement('a');
a.href=url;a.download=`ledgerly-backup-${todayStr}.json`;a.click();
URL.revokeObjectURL(url);
const at=new Date().toISOString();saveLS('ft_lastBackupAt',JSON.stringify(at));setLastBackupAt(at);
}
function handleImportFile(e){
const file=e.target.files&&e.target.files[0];
if(!file)return;
const reader=new FileReader();
reader.onload=ev=>{
try{
const parsed=JSON.parse(ev.target.result);
if(parsed.backupVersion!==1||!parsed.data||typeof parsed.data!=='object'){alert('That doesn\'t look like a Ledgerly backup file.');return;}
const keyCount=Object.keys(parsed.data).length;
if(!window.confirm(`Restore this backup?\n\nExported: ${parsed.exportedAt?new Date(parsed.exportedAt).toLocaleString('en-NZ'):'unknown'}\n${keyCount} data keys\n\nThis will REPLACE all current data in the app. This cannot be undone.`))return;
const old=Object.keys(localStorage).filter(k=>k.startsWith('ft_')).map(k=>[k,localStorage.getItem(k)]);
const clear=()=>Object.keys(localStorage).filter(k=>k.startsWith('ft_')).forEach(k=>localStorage.removeItem(k));
clear();
try{Object.entries(parsed.data).forEach(([k,v])=>{if(k.startsWith('ft_'))localStorage.setItem(k,v);});}
catch(err){clear();old.forEach(([k,v])=>localStorage.setItem(k,v));alert('There isn\'t enough storage for that backup. Nothing was changed.');return;}
window.location.reload();
}catch(err){alert('Could not read that file.');}
};
reader.readAsText(file);
e.target.value='';
}

return(
<div style={{minHeight:"100vh",background:C.bg,fontFamily:F.sans,color:C.t1,paddingBottom:80}}>
<style>{CSS}</style>
{keyPrompt&&<SyncKeyForm key={keyPrompt} wrong={keyPrompt==='wrong'} onSave={k=>{saveLS(API_KEY_LS,k);setKeyPrompt(null);handleSync();}} onCancel={()=>{setKeyPrompt(null);setSyncError('Not synced: the bank sync key is needed.');}}/>}
<div style={{background:"linear-gradient(180deg,#0f172a 0%,#0a0f1e 100%)",borderBottom:`1px solid ${C.border}`,padding:"14px 24px 12px",paddingTop:'calc(env(safe-area-inset-top) + 16px)',position:"sticky",top:0,zIndex:50}}>
<div style={{maxWidth:720,margin:"0 auto"}}>
<div style={{fontFamily:"'DM Serif Display',serif",fontSize:26,letterSpacing:"-0.5px",marginBottom:12}} onClick={()=>{setHeaderTapCount(prev=>{const next=prev+1;clearTimeout(headerTapTimer.current);if(next>=5){const enabled=localStorage.getItem('ft_akahu_enabled')==='true';if(enabled){if(!confirmAkahuOff())return 0;localStorage.removeItem('ft_akahu_enabled');alert('Akahu sync disabled. Reloading...');}else{saveLS('ft_akahu_enabled','true');alert('Akahu sync enabled. Reloading...');}window.location.reload();return 0;}headerTapTimer.current=setTimeout(()=>setHeaderTapCount(0),1500);return next;});}}>Ledgerly</div>
<div style={{display:"flex",gap:4,alignItems:"center"}}>
{[{key:"weekly",label:"W"},{key:"fortnightly",label:"Fn"},{key:"monthly",label:"M"},{key:"yearly",label:"Y"}].map(p=><button key={p.key} onClick={()=>{captureChartsAnchor();setDisplayPeriod(p.key);setAllTime(false);}} style={{border:`1px solid ${displayPeriod===p.key&&!allTime?C.green:C.border}`,borderRadius:8,padding:"5px 10px",fontSize:12,fontWeight:700,cursor:"pointer",background:displayPeriod===p.key&&!allTime?"rgba(110,231,183,.1)":"none",color:displayPeriod===p.key&&!allTime?C.green:C.t3,whiteSpace:"nowrap"}}>{p.label}</button>)}
</div>
</div>
</div>

<div style={{maxWidth:720,margin:"0 auto",padding:"20px 16px 0"}}>

{storageFull&&<div role="alert" style={{display:"flex",alignItems:"center",gap:8,background:"rgba(251,113,133,.08)",border:"1px solid rgba(251,113,133,.35)",borderRadius:10,padding:"7px 12px",marginBottom:10,fontSize:12,color:C.red}}><span style={{flex:1}}>Storage full: export a backup. Your latest changes aren't saved.</span><button onClick={exportData} className="rb">Export</button></div>}
{view==="dashboard"&&<>
{showBackupBanner&&<div style={{display:"flex",alignItems:"center",gap:8,background:"rgba(251,191,36,.08)",border:"1px solid rgba(251,191,36,.3)",borderRadius:10,padding:"7px 12px",marginBottom:10,fontSize:12}}>
<button onClick={exportData} style={{flex:1,textAlign:"left",background:"none",border:"none",color:C.amber,cursor:"pointer",fontSize:12,fontFamily:F.sans,padding:0}}>{backupAgeDays==null?"No backup yet":`Last backup ${backupAgeDays} day${backupAgeDays===1?"":"s"} ago`} · <span style={{textDecoration:"underline"}}>Export now</span></button>
<button onClick={()=>setBackupSnoozeUntil(new Date(Date.now()+7*DAY_MS).toISOString())} title="Remind me in 7 days" style={{background:"none",border:"none",color:C.t4,cursor:"pointer",fontSize:15,padding:0}}>×</button>
</div>}
{!(reviewEntry&&reviewEntry.openedAt)&&<button onClick={openReview} style={{width:"100%",textAlign:"left",background:"linear-gradient(135deg,rgba(110,231,183,.12),rgba(59,130,246,.1))",border:"1px solid rgba(110,231,183,.35)",borderRadius:12,padding:"12px 14px",marginBottom:12,cursor:"pointer",fontFamily:F.sans}}>
<div style={{fontSize:14,fontWeight:700,color:C.t1}}>Your {MON_LONG[reviewDate.getMonth()]} review is ready</div>
<div style={{fontSize:11,color:C.t3,marginTop:2}}>Net worth, rates, what ran over and one thing to do · 2 minutes ›</div>
</button>}
{reviewEntry&&reviewEntry.openedAt&&<div style={{textAlign:"right",marginTop:-4,marginBottom:8}}><button onClick={()=>setShowReview(true)} style={{background:"none",border:"none",color:C.t4,fontSize:11,cursor:"pointer",padding:0}}>{MON_LONG[reviewDate.getMonth()]} review ›</button></div>}
{showReview&&<MonthlyReview y={reviewDate.getFullYear()} m={reviewDate.getMonth()} transactions={syncedTransactions} kiwisaverCfg={kiwisaverCfg} repaymentSplits={repaymentSplits} heEstimates={heEstimates} snapshots={networthSnapshots} freedomPlan={freedomPlan} portions={mortgagePortions} emergencyFund={emergencyFundTotalApp} bufferTarget={bufferTargetApp} review={reviewEntry} onNote={setReviewNote} onClose={()=>setShowReview(false)} pastReviews={monthlyReviews.filter(r=>r.month!==reviewKey&&r.note&&r.note.trim()).sort((a,b)=>b.month.localeCompare(a.month))}/>}
<div style={{marginBottom:16}}>
{AKAHU_ENABLED&&<button onClick={()=>{captureChartsAnchor();setActualsMode(v=>!v);setScenarioMode(false);}} style={{width:"100%",background:actualsMode?"rgba(6,182,212,.15)":C.card,border:`1px solid ${actualsMode?C.cyan:C.border}`,borderRadius:10,padding:"9px 16px",color:actualsMode?C.cyan:C.t3,fontSize:12,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
<span style={{whiteSpace:'nowrap',flexShrink:0}}>🔍 Actuals Mode</span>
<span style={{fontSize:11,color:C.t3}}>Show real bank transaction data</span>
</button>}
{AKAHU_ENABLED&&actualsMode&&<div style={{marginBottom:8}}>
<div className="tt">{[{o:0,l:`This ${PWORD[displayPeriod]} so far`},{o:-1,l:`Last full ${PWORD[displayPeriod]}`}].map(x=>(
<button key={x.o} onClick={()=>{captureChartsAnchor();setActualsOffset(x.o);}} className="tb" style={{background:actualsOffset===x.o?"rgba(6,182,212,.18)":"transparent",color:actualsOffset===x.o?C.cyan:C.t4,fontSize:12}}>{x.l}</button>
))}</div>
<div style={{fontSize:11,color:C.t4,marginTop:5,textAlign:"center"}}>{fmtRangeDay(periodRange.start)} – {fmtRangeDay(periodRange.end)}</div>
</div>}
<button onClick={()=>{setScenarioMode(v=>!v);setActualsMode(false);}} style={{width:"100%",background:scenarioMode?"rgba(167,139,250,.15)":C.card,border:`1px solid ${scenarioMode?C.purple:C.border}`,borderRadius:10,padding:"9px 16px",color:scenarioMode?C.purple:C.t3,fontSize:12,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
<span style={{whiteSpace:'nowrap',flexShrink:0}}>🔮 Scenario Mode</span>
{scenarioMode&&<span style={{fontSize:11,color:C.t3}}>What if my income/expenses changed?</span>}
</button>
{scenarioMode&&(
<div style={{background:"rgba(167,139,250,.18)",border:`1px solid rgba(167,139,250,.5)`,borderRadius:"0 0 10px 10px",padding:"14px 16px",marginTop:-1}}>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:10}}>
{[{key:"income",label:`Income per ${scenarioPWord}`,signKey:"incomeSign"},{key:"expenses",label:`Expenses per ${scenarioPWord}`,signKey:"expensesSign"}].map(({key,label,signKey})=>{
const isNeg=scenarioDelta[signKey]===-1;const absVal=Math.abs(scenarioDelta[key])||"";
return <div key={key}><label style={{fontSize:10,color:C.purple,display:"block",marginBottom:5,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{label}</label><div style={{display:"flex",gap:6,alignItems:"center"}}><button onClick={()=>setScenarioDelta(d=>({...d,[signKey]:d[signKey]*-1}))} style={{background:isNeg?"rgba(251,113,133,.2)":"rgba(110,231,183,.2)",border:`1px solid ${isNeg?C.red:C.green}`,borderRadius:6,padding:"6px 10px",color:isNeg?C.red:C.green,fontSize:13,fontWeight:700,cursor:"pointer",flexShrink:0}}>{isNeg?"−":"+"}</button><input type="text" inputMode="numeric" className="fi" placeholder="0" value={absVal} onFocus={e=>e.target.select()} onChange={e=>{const v=Number(typed(e).replace(/[^0-9.]/g,""))||0;setScenarioDelta(d=>({...d,[key]:v}));}} style={{flex:1,minWidth:0}}/></div></div>;
})}
</div>
<div style={{fontSize:11,color:C.t3}}>Scenario balance: <Mono color={scenarioBalance>=0?C.green:C.red} size={11}>{scenarioBalance>=0?"+":"−"}{fmt(Math.abs(scenarioBalance))}</Mono> <span style={{color:C.t5}}>vs actual {balance>=0?"+":"−"}{fmt(Math.abs(balance))}</span></div>
<button onClick={()=>setScenarioDelta({income:0,expenses:0,incomeSign:1,expensesSign:1})} style={{marginTop:8,background:"none",border:`1px solid ${C.t5}`,borderRadius:6,padding:"3px 10px",color:C.t4,fontSize:11,cursor:"pointer"}}>Reset</button>
</div>
)}
</div>

<div className="hscroll" style={{marginBottom:20}}>
{[
{label:`${periodLabel} Income${isEstimate?" (est.)":""}`,value:fmt(displayIncomeFigure),color:C.green,scenario:scenarioMode&&!!scenarioDelta.income,sub:[displayKs.total>0?`+${fmt(displayKs.total)} KiwiSaver`:null,threePayMonth?"3-pay month":null].filter(Boolean).join(" · ")||undefined},
{label:`${periodLabel} Outgoings${isEstimate?" (est.)":""}`,value:fmt(displayExpensesFigure),color:C.red,scenario:scenarioMode&&!!scenarioDelta.expenses,note:pace&&hasActualData?{text:`Day ${pace.day} of ${pace.length} · ${fmt(pace.spent)} spent (excl. savings) · usually ${fmt(pace.usual)} by now`,color:pace.color}:null},
{label:`Net Balance${isEstimate?" (est.)":""}`,value:(displayBalance<0?"−":"+")+fmt(Math.abs(displayBalance)),color:balanceTone==='good'?C.green:balanceTone==='warn'?C.amber:C.red,scenario:scenarioMode,highlight:true,sub:"after savings and investing"},
{label:"Savings Rate",value:`${fmtN(displaySavingsRate)}%`,color:displaySavingsRate>=20?C.green:displaySavingsRate>=10?C.amber:C.red,sub:displaySavingsRate>=20?"On track":displaySavingsRate>=10?"Could be higher":"Low",note:savingsBackOut>0?{text:`came back out ${fmt(savingsBackOut)}`}:null},
{label:"Freedom Rate",value:`${fmtN(displayFreedomRate)}%`,color:displayFreedomRate>=15?C.green:displayFreedomRate>=10?C.amber:C.red,sub:`${displayFreedomRate>=15?"Strong":displayFreedomRate>=10?"On track":"Build up"}${kiwisaverCfg.enabled?" · incl. KiwiSaver":""}`},
{label:"Home Equity",value:`${fmtN(displayHomeEquityRate)}%`,color:C.t1,sub:noRepaymentsMatched?undefined:`${fmt(displayHomeEquity)}${homeEquityIsEst?' est.':''}`,note:noRepaymentsMatched?{text:"No mortgage repayments matched: check portion links",color:C.amber}:null},
].map(c=>(
<StatCard key={c.label} label={c.label} value={c.value} color={c.color} sub={c.sub} note={c.note}
bg={c.scenario?"rgba(167,139,250,.2)":c.highlight?(balanceTone==="good"?"rgba(110,231,183,.08)":balanceTone==="warn"?"rgba(251,191,36,.08)":"rgba(251,113,133,.08)"):C.card}
border={c.scenario?"rgba(167,139,250,.7)":c.highlight?(balanceTone==="good"?"rgba(110,231,183,.2)":balanceTone==="warn"?"rgba(251,191,36,.2)":"rgba(251,113,133,.2)"):C.border}
labelColor={c.scenario?C.purple:C.t3}/>
))}
</div>
{freedomPlan.ready&&<div onClick={()=>setView("networth")} style={{fontSize:11,color:C.t3,marginTop:-12,marginBottom:20,cursor:"pointer"}}>Freedom date: <span style={{color:freedomPlan.result.reached?C.green:C.t3,fontWeight:600}}>{freedomDateLabel(freedomPlan)}</span> <span style={{color:C.t5}}>›</span></div>}

{actualsMode&&syncedTransactions.length>0?<MoneyKeptCard entries={entries} recent={recentApp} displayPeriod={displayPeriod} title={`${actualsOffset===0?'This':'Last full'} ${PWORD[displayPeriod]}${actualsOffset===0?' so far':''}`} gap={hasActualData?actualIncome-actualExpenses:null} likely={pace?pace.projectedLeftOver:null} saved={actualSavingsAmt} invested={actualFreedomAmt} kept={actualIncome-actualTrueExp} onPick={k=>{captureChartsAnchor();setDisplayPeriod(k);}}/>:<div className="card">
<div style={{fontSize:13,fontWeight:600,color:C.t2,marginBottom:14}}>Net balance across all periods <span style={{fontSize:11,color:C.t4}}>· tap to switch</span></div>
<div className="hscroll">
{PERIODS.map(p=>{let inc=0,exp=0;entries.filter(e=>e.recur!=="One-off").forEach(e=>{const a=periodAmt(e,p.days);if(e.type==="income")inc+=a;else exp+=a;});let bal=inc-exp;if(actualsMode&&hasActualData&&p.key===displayPeriod){bal=actualIncome-actualExpenses;}return(
<div key={p.key} className={`cc ${displayPeriod===p.key?"active":""}`} onClick={()=>{captureChartsAnchor();setDisplayPeriod(p.key);}} style={{minWidth:110,width:"calc(25% - 9px)"}}>
<div style={{fontSize:10,color:displayPeriod===p.key?C.green:C.t3,fontWeight:700,marginBottom:6,textTransform:"uppercase",letterSpacing:".07em"}}>{p.label}</div>
<Mono color={bal>=0?C.green:C.red} size={13}>{bal>=0?"+":"−"}{fmt(bal)}</Mono>
</div>
);})}
</div>
</div>}

<div className="card" style={scenarioMode?{background:"rgba(167,139,250,.18)",border:`1px solid rgba(167,139,250,.5)`}:actualsMode?{background:"rgba(6,182,212,.06)",border:`1px solid rgba(6,182,212,.2)`}:{}}>
<Row mb={14}><div style={{fontSize:14,fontWeight:600}}>Expense Ratio</div><div style={{background:`${displayStatusColor}22`,color:displayStatusColor,padding:"4px 12px",borderRadius:20,fontSize:12,fontWeight:700}}>{displayStatusLabel}</div></Row>
{(()=>{const wExp=Math.max(0,Math.min(displayRatio,100));const wSav=Math.max(0,Math.min(displaySavingsRatio,100-wExp));const wFree=Math.max(0,Math.min(displayFreedomRatio,100-wExp-wSav));return(<>
<div style={{height:14,background:C.border,borderRadius:7,overflow:"hidden",marginBottom:10,display:"flex"}}>
<div style={{height:"100%",width:`${wExp}%`,background:`linear-gradient(90deg,${C.green},${displayStatusColor})`,transition:"width .6s ease",flexShrink:0}}/>
{wSav>0&&<div style={{height:"100%",width:`${wSav}%`,background:"linear-gradient(90deg,#06b6d4,#0ea5e9)",opacity:.6,transition:"width .6s ease",flexShrink:0}}/>}
{wFree>0&&<div style={{height:"100%",width:`${wFree}%`,background:`linear-gradient(90deg,${C.purple},#8b5cf6)`,opacity:.75,transition:"width .6s ease",flexShrink:0}}/>}
</div>
<div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.t3,marginBottom:8}}>
<span>{fmtN(displayRatio)}% expenses</span>
{displaySavingsRatio>0&&<span style={{color:"rgba(6,182,212,.8)"}}>+{fmtN(displaySavingsRatio)}% savings</span>}
<span>Target: under 75%</span>
</div>
<div style={{fontSize:12,marginBottom:10,color:displayLeftOver<0?C.red:C.t2}}>Left over: <span style={{fontFamily:F.mono,fontWeight:600}}>{displayLeftOver<0?"−":""}{fmt(displayLeftOver)}</span> ({displayLeftOver<0?"−":""}{fmtN(Math.abs(displayLeftOverPct))}%)</div>
{pace&&hasActualData&&<div style={{fontSize:11,marginTop:-6,marginBottom:10,color:pace.projectedLeftOver<0?C.red:C.t3}}>On track to finish with <span style={{fontFamily:F.mono,fontWeight:600}}>{pace.projectedLeftOver<0?"−":""}{fmt(pace.projectedLeftOver)}</span> <span style={{color:C.t5}}>(based on your last {pace.periods} {PWORD[displayPeriod]}{pace.periods===1?"":"s"}{pace.due.length>0?`, includes ${pace.due.map(d=>`${fmt(d.amount)} ${d.label}`).join(' and ')} still due`:''})</span></div>}
<div style={{display:"flex",gap:12,fontSize:11,flexWrap:"wrap"}}>
<div style={{display:"flex",alignItems:"center",gap:5}}><span style={{display:"inline-block",width:10,height:10,borderRadius:2,background:displayStatusColor}}/><span style={{color:C.t3}}>Expenses ({fmt(displayRatioExpAmt)})</span></div>
{displaySavingsRatio>0&&<div style={{display:"flex",alignItems:"center",gap:5}}><span style={{display:"inline-block",width:10,height:10,borderRadius:2,background:"rgba(6,182,212,.6)"}}/><span style={{color:C.t3}}>Savings ({fmt(displayRatioSavAmt)})</span></div>}
{displayFreedomRatio>0&&<div style={{display:"flex",alignItems:"center",gap:5}}><span style={{display:"inline-block",width:10,height:10,borderRadius:2,background:C.purple,opacity:.75}}/><span style={{color:C.t3}}>Investments ({fmt(displayFreedomAmt)})</span></div>}
</div>
</>);})()}
</div>

{(expByCategory.length>0||actualByCategory.length>0)&&(
<div className="card">
<Row mb={16}><div style={{fontSize:14,fontWeight:600}}>Spending by Category <span style={{fontSize:11,color:C.t3,fontWeight:400}}>({periodLabel})</span></div>{!actualsMode&&<button onClick={()=>setBudgetEditing(v=>!v)} className={`rb ${budgetEditing?"on":""}`}>{budgetEditing?"Done":"Budget"}</button>}</Row>
{actualsMode&&hasActualData?combinedExpCategories.map(({cat,budgetAmt:bAmt,actualAmt})=>{
const maxAmt=Math.max(bAmt,actualAmt,1);
const overBudget=bAmt>0&&actualAmt>bAmt;
const isSavingsCat=SAVINGS_CATS.has(cat);
const overColor=isSavingsCat?C.green:C.red;
return(
<div key={cat} style={{marginBottom:14}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",fontSize:13,marginBottom:5}}>
<span style={{color:C.t2,display:"flex",alignItems:"center",gap:6}}><span style={{display:"inline-block",width:8,height:8,borderRadius:"50%",background:CAT_COLORS[cat]||C.t2}}/>{cat}{overBudget&&<span style={{fontSize:10,background:isSavingsCat?"rgba(110,231,183,.15)":"rgba(251,113,133,.15)",color:overColor,borderRadius:6,padding:"1px 6px",fontWeight:700}}>over</span>}</span>
<div style={{display:"flex",alignItems:"center",gap:6}}>{bAmt>0&&<span style={{fontSize:10,color:C.t5,fontFamily:F.mono}}>{fmt(bAmt)}</span>}<Mono color={overBudget?overColor:C.t1} size={13}>{fmt(actualAmt)}</Mono></div>
</div>
{bAmt>0&&<div style={{height:5,background:C.border,borderRadius:3,marginBottom:3,overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min((bAmt/maxAmt)*100,100)}%`,background:CAT_COLORS[cat]||C.t2,opacity:0.3,borderRadius:3}}/></div>}
<div style={{height:5,background:C.border,borderRadius:3,overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min((actualAmt/maxAmt)*100,100)}%`,background:overBudget?overColor:CAT_COLORS[cat]||C.t2,borderRadius:3}}/></div>
</div>
);
}):expByCategory.map(([cat,amt])=>{
const pct=totalExpenses>0?(amt/totalExpenses)*100:0;
const monthlyBase=budgetLimits[cat]||null;
const budgetAmt=monthlyBase?monthlyBase*(pDays/30.44):null;
const overBudget=budgetAmt&&amt>budgetAmt;
const budgetPct=budgetAmt?Math.min((amt/budgetAmt)*100,100):null;
const budgetLinePct=budgetAmt&&totalExpenses>0?Math.min((budgetAmt/totalExpenses)*100,100):null;
const overPct=budgetAmt&&pct>budgetLinePct?pct-budgetLinePct:0;
const pw=({weekly:"wk",fortnightly:"fn",monthly:"mo",yearly:"yr"})[displayPeriod];
return(
<div key={cat} style={{marginBottom:14}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",fontSize:13,marginBottom:5}}>
<span style={{color:C.t2,display:"flex",alignItems:"center",gap:6}}><span style={{display:"inline-block",width:8,height:8,borderRadius:"50%",background:CAT_COLORS[cat]||C.t2}}/>{cat}{overBudget&&<span style={{fontSize:10,background:"rgba(251,113,133,.15)",color:C.red,borderRadius:6,padding:"1px 6px",fontWeight:700}}>over</span>}</span>
<div style={{display:"flex",alignItems:"center",gap:8}}>
{budgetEditing?(
<div style={{display:"flex",alignItems:"center",gap:4}}>
<span style={{fontSize:10,color:C.t4}}>$/{pw}</span>
<input type="text" inputMode="decimal" value={monthlyBase?String(Math.round(monthlyBase*(pDays/30.44))):""} onFocus={e=>e.target.select()} onChange={e=>{const v=typed(e);setBudgetLimits(prev=>v?{...prev,[cat]:Number(v)*(30.44/pDays)}:Object.fromEntries(Object.entries(prev).filter(([x])=>x!==cat)));}} placeholder="no limit" style={{width:72,background:C.bg,border:`1px solid ${C.t5}`,borderRadius:6,padding:"3px 6px",color:C.t1,fontSize:12,fontFamily:F.mono,textAlign:"right"}}/>
</div>
):(
<span style={{fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",color:overBudget?C.red:C.t1}}>{fmt(amt)}{budgetAmt&&<span style={{fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",color:C.t4,fontSize:11}}> / {fmt(budgetAmt)}</span>}</span>
)}
</div>
</div>
<div style={{height:6,background:C.border,borderRadius:3,overflow:"visible",position:"relative"}}>
<div style={{height:"100%",width:`${budgetAmt?Math.min(pct,budgetLinePct):pct}%`,background:CAT_COLORS[cat]||C.t2,borderRadius:3,transition:"width .5s ease",position:"absolute",top:0,left:0}}/>
{overPct>0&&<div style={{height:"100%",width:`${overPct}%`,background:C.red,borderRadius:"0 3px 3px 0",position:"absolute",top:0,left:`${budgetLinePct}%`}}/>}
{budgetLinePct&&<div style={{position:"absolute",top:-3,left:`${budgetLinePct}%`,width:2,height:12,background:C.red,borderRadius:1,transform:"translateX(-50%)",boxShadow:`0 0 4px ${C.red}`,zIndex:2}}/>}
</div>
{budgetAmt&&!budgetEditing&&<div style={{fontSize:10,fontFamily:F.sans,fontWeight:700,letterSpacing:"-0.02em",color:overBudget?C.red:C.t4,marginTop:3,textAlign:"right"}}>{overBudget?`${fmt(amt-budgetAmt)} over budget`:`${fmt(budgetAmt-amt)} remaining`}</div>}
</div>
);
})}
</div>
)}

{(incByCategory.length>0||actualIncByCategory.length>0)&&(
<div className="card">
<div style={{fontSize:14,fontWeight:600,marginBottom:16}}>Income by Source <span style={{fontSize:11,color:C.t3,fontWeight:400}}>({periodLabel})</span></div>
{actualsMode&&hasActualData?combinedIncCategories.map(({cat,budgetAmt:bAmt,actualAmt})=>{
const maxAmt=Math.max(bAmt,actualAmt,1);
return(
<div key={cat} style={{marginBottom:12}}>
<div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:5}}>
<span style={{color:C.t2,display:"flex",alignItems:"center",gap:6}}><span style={{display:"inline-block",width:8,height:8,borderRadius:"50%",background:CAT_COLORS[cat]||C.green}}/>{cat}</span>
<div style={{display:"flex",alignItems:"center",gap:6}}>{bAmt>0&&<span style={{fontSize:10,color:C.t5,fontFamily:F.mono}}>{fmt(bAmt)}</span>}<Mono color={C.green} size={13}>{fmt(actualAmt)}</Mono></div>
</div>
{bAmt>0&&<div style={{height:4,background:C.border,borderRadius:3,marginBottom:3,overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min((bAmt/maxAmt)*100,100)}%`,background:CAT_COLORS[cat]||C.green,opacity:0.3,borderRadius:3}}/></div>}
<div style={{height:6,background:C.border,borderRadius:3,overflow:"hidden"}}><div style={{height:"100%",width:`${Math.min((actualAmt/maxAmt)*100,100)}%`,background:CAT_COLORS[cat]||C.green,borderRadius:3}}/></div>
</div>
);
}):incByCategory.map(([cat,amt])=>{
const pct=totalIncome>0?(amt/totalIncome)*100:0;
return(
<div key={cat} style={{marginBottom:12}}>
<div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:5}}>
<span style={{color:C.t2,display:"flex",alignItems:"center",gap:6}}><span style={{display:"inline-block",width:8,height:8,borderRadius:"50%",background:CAT_COLORS[cat]||C.green}}/>{cat}</span>
<Mono color={C.t1} size={13}>{fmt(amt)}</Mono>
</div>
<div style={{height:6,background:C.border,borderRadius:3,overflow:"hidden"}}><div style={{height:"100%",width:`${pct}%`,background:CAT_COLORS[cat]||C.green,borderRadius:3,transition:"width .5s ease"}}/></div>
<div style={{fontSize:10,color:C.t4,marginTop:3,textAlign:"right"}}>{fmtN(pct)}% of income</div>
</div>
);
})}
</div>
)}
{actualsMode&&<TrendsCard transactions={syncedTransactions} kiwisaverCfg={kiwisaverCfg} repaymentSplits={repaymentSplits} heEstimates={heEstimates}/>}
{syncedTransactions.length>0&&<RecurringCard transactions={syncedTransactions} dismissed={recurringDismissed} setDismissed={setRecurringDismissed}/>}
<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12,marginTop:4}}>
<div style={{fontSize:11,color:C.t4,textTransform:"uppercase",letterSpacing:".08em",fontWeight:700}}>{allTime?"All Time Charts":displayPeriod==="yearly"?"Monthly Charts":"Daily Charts"}</div>
<button onClick={()=>{captureChartsAnchor();setAllTime(v=>!v);}} style={{border:`1px solid ${allTime?C.green:C.border}`,borderRadius:8,padding:"5px 10px",fontSize:12,fontWeight:700,cursor:"pointer",background:allTime?"rgba(110,231,183,.1)":"none",color:allTime?C.green:C.t3,whiteSpace:"nowrap"}}>All time</button>
</div>
<div ref={chartsRef}>
<Histogram entries={entries} displayPeriod={allTime?"allyears":displayPeriod} actualsMode={actualsMode} syncedTransactions={syncedTransactions}/>
<CalendarWidget entries={entries} displayPeriod={allTime?"allyears":displayPeriod} actualsMode={actualsMode} syncedTransactions={syncedTransactions}/>
</div>
<UpcomingPayments payments={upcomingPayments} setPayments={setUpcomingPayments} entries={entries} displayPeriod={displayPeriod} akahuBalances={akahuBalances}/>
</>}

{view==="entries"&&<>
<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:16}}>
<span style={{background:C.border,color:C.t2,fontSize:12,padding:"4px 14px",borderRadius:20}}>Shown as <strong style={{color:C.t1}}>{periodLabel}</strong> · NZD</span>
<button onClick={()=>setShowAddForm(v=>!v)} style={{background:showAddForm?"rgba(110,231,183,.15)":"linear-gradient(135deg,#6ee7b7,#3b82f6)",border:showAddForm?`1px solid ${C.green}`:"none",borderRadius:10,padding:"9px 18px",color:showAddForm?C.green:C.bg,fontWeight:700,fontSize:13,cursor:"pointer"}}>{showAddForm?"✕ Cancel":"＋ Add Entry"}</button>
</div>
{showAddForm&&<div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:20,padding:24,marginBottom:20}}>
<div className="tt" style={{marginBottom:16}}>
<button className={`tb ${form.type==="income"?"inc":"off"}`} onClick={()=>setForm(f=>({...f,type:"income",category:INCOME_CATS[0]}))}>Income</button>
<button className={`tb ${form.type==="expense"?"exp":"off"}`} onClick={()=>setForm(f=>({...f,type:"expense",category:EXPENSE_CATS[0]}))}>Expense / Savings / Investment</button>
</div>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:12}}>
<div><label style={{fontSize:12,color:C.t3,display:"block",marginBottom:6}}>Description</label><input className="fi" placeholder="e.g. Netflix" value={form.label} onChange={e=>setForm(f=>({...f,label:e.target.value}))}/></div>
<div><label style={{fontSize:12,color:C.t3,display:"block",marginBottom:6}}>Category</label><select className="fi" value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))}>{(form.type==="income"?INCOME_CATS:EXPENSE_CATS).map(c=><option key={c}>{c}</option>)}</select></div>
<div><label style={{fontSize:12,color:C.t3,display:"block",marginBottom:6}}>{form.recur==="Variable"?"Estimate ($)":"Amount ($)"}</label><input className="fi" type="text" inputMode="decimal" placeholder="0.00" value={form.amount} onFocus={e=>e.target.select()} onChange={e=>setForm(f=>({...f,amount:typed(e)}))}/></div>
</div>
<div style={{marginBottom:12}}><label style={{fontSize:12,color:C.t3,display:"block",marginBottom:8}}>Frequency</label><div className="hscroll">{RECUR_OPT.map(r=>{const isActive=form.recur===r;return <button key={r} className={`rb ${isActive?(r==="One-off"||r==="Variable"?"oo":"on"):""}`} onClick={()=>setForm(f=>({...f,recur:r}))}>{r}</button>;})}</div>{form.recur==="Variable"&&<div style={{fontSize:11,color:C.amber,marginTop:5}}>Amount is a monthly estimate. Log actual bills from Entries tab.</div>}</div>
<div style={{marginBottom:20}}><label style={{fontSize:12,color:C.t3,display:"block",marginBottom:6}}>{form.recur==="One-off"?"Date":"Start Date"}</label><input className="fi" type="date" value={form.startDate} onChange={e=>setForm(f=>({...f,startDate:e.target.value}))}/>{form.recur!=="One-off"&&<div style={{fontSize:11,color:C.t4,marginTop:5}}>Repeats {form.recur.toLowerCase()} from this date.</div>}{form.recur==="One-off"&&<div style={{fontSize:11,color:C.amber,marginTop:5}}>Appears in calendar on this date only.</div>}</div>
<button className="add-btn" style={{width:"100%"}} onClick={()=>{handleAdd();setShowAddForm(false);setForm(f=>({...f,label:"",amount:""}));}}>Add Entry</button>
</div>}
{entries.length===0?<div style={{textAlign:"center",color:C.t4,padding:"60px 0",fontSize:14}}>No entries yet</div>:(()=>{
const pastOneOffs=entries.filter(e=>e.recur==="One-off"&&e.startDate<todayStr);
const active=entries.filter(e=>!(e.recur==="One-off"&&e.startDate<todayStr));
return <>
{active.filter(e=>e.type==="income").length>0&&<div style={{marginBottom:20}}>
<div onClick={()=>setShowIncomeSection(v=>!v)} style={{display:"flex",alignItems:"center",gap:6,cursor:"pointer",marginBottom:10}}>
<div style={{fontSize:11,color:C.green,letterSpacing:".08em",textTransform:"uppercase",fontWeight:700}}>Income</div>
<span style={{color:C.green,fontSize:10,display:"inline-block",transform:showIncomeSection?"rotate(180deg)":"rotate(0deg)",transition:"transform .2s"}}>▾</span>
</div>
{showIncomeSection&&active.filter(e=>e.type==="income").map(e=><EntryRow key={`${e.id}-${displayPeriod}`} entry={e} onDelete={handleDelete} onEdit={handleEdit} displayPeriod={displayPeriod} swipeable={true}/>)}
</div>}
{active.filter(e=>e.type==="expense").length>0&&<div style={{marginBottom:20}}>
<div onClick={()=>setShowExpenseSection(v=>!v)} style={{display:"flex",alignItems:"center",gap:6,cursor:"pointer",marginBottom:10}}>
<div style={{fontSize:11,color:C.red,letterSpacing:".08em",textTransform:"uppercase",fontWeight:700}}>Expenses, Savings &amp; Investments</div>
<span style={{color:C.red,fontSize:10,display:"inline-block",transform:showExpenseSection?"rotate(180deg)":"rotate(0deg)",transition:"transform .2s"}}>▾</span>
</div>
{showExpenseSection&&active.filter(e=>e.type==="expense").map(e=><EntryRow key={`${e.id}-${displayPeriod}`} entry={e} onDelete={handleDelete} onEdit={handleEdit} displayPeriod={displayPeriod} swipeable={true}/>)}
</div>}
{pastOneOffs.length>0&&<div style={{marginTop:8}}><div onClick={()=>setShowPastOneOffs(v=>!v)} style={{display:"flex",alignItems:"center",justifyContent:"space-between",cursor:"pointer",padding:"8px 12px",background:C.card,borderRadius:10,marginBottom:showPastOneOffs?10:0}}><div style={{fontSize:11,color:C.t4,fontWeight:700,textTransform:"uppercase",letterSpacing:".08em"}}>Past one-offs <span style={{background:C.border,color:C.t3,borderRadius:10,padding:"1px 8px",marginLeft:6,fontSize:10}}>{pastOneOffs.length}</span></div><span style={{color:C.t4,fontSize:13,display:"inline-block",transform:showPastOneOffs?"rotate(180deg)":"rotate(0deg)",transition:"transform .2s"}}>▾</span></div>{showPastOneOffs&&pastOneOffs.map(e=><EntryRow key={`${e.id}-${displayPeriod}`} entry={e} onDelete={handleDelete} onEdit={handleEdit} displayPeriod={displayPeriod} swipeable={true}/>)}</div>}
</>;
})()}
{AKAHU_ENABLED&&<>
<div style={{borderTop:`1px solid ${C.border}`,marginTop:24,paddingTop:20,marginBottom:16}}>
<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:4}}>
<div>
<div style={{fontSize:13,fontWeight:700,color:C.t1}}>Bank Transactions</div>
<div style={{fontSize:11,color:C.t3,marginTop:2}}>
{lastSynced?`Last synced: ${new Date(lastSynced).toLocaleString('en-NZ')}`:'Not yet synced'}
</div>
{akahuBalances.map(b=><StaleAccount key={b.id} account={b} lastSynced={lastSynced}/>)}
</div>
<div style={{display:"flex",alignItems:"center"}}>
<button onClick={handleSync} disabled={syncing} style={{background:syncing?C.border:"rgba(110,231,183,.1)",border:`1px solid ${syncing?C.t5:C.green}`,borderRadius:8,padding:"7px 14px",color:syncing?C.t4:C.green,fontSize:12,fontWeight:700,cursor:syncing?"default":"pointer"}}>
{syncing?"↻ Syncing...":"↻ Sync"}
</button>
</div>
</div>
</div>
{syncError&&(
<div style={{background:"rgba(251,191,36,.08)",border:"1px solid rgba(251,191,36,.3)",borderRadius:8,padding:"8px 12px",marginBottom:12,fontSize:12,color:C.amber}}>
⏱ {syncError}
</div>
)}
<BankCheck onCheck={checkAgainstBank} onAdd={addCheckedRows} onDelete={deleteTransaction} ignored={bankCheckIgnored} setIgnored={setBankCheckIgnored} accountMap={akahuAccountMap}/>
{syncedTransactions.length===0?(
<div style={{fontSize:12,color:C.t4,fontStyle:"italic",marginTop:8}}>Press sync to fetch your bank transactions</div>
):(
<>
<div style={{display:"flex",gap:8,marginBottom:12}}>
<input className="fi" placeholder="Search transactions..." value={txSearch} onChange={e=>{setTxSearch(e.target.value);setTxLimit(90);}} style={{flex:1,padding:"8px 12px",fontSize:14}}/>
<select className="fi" value={txCatFilter} onChange={e=>{setTxCatFilter(e.target.value);setTxLimit(90);}} style={{width:130,padding:"8px 10px",fontSize:13}}>
<option value="">All categories</option>
{[...EXPENSE_CATS,...BANK_INCOME_CATS].map(c=><option key={c} value={c}>{c}</option>)}
</select>
</div>
<div style={{maxHeight:480,overflowY:"auto"}}>
{displayedTransactions.map(t=>(
<TransactionRow key={t.id} t={t} akahuAccountMap={akahuAccountMap} isEditing={txEditingId===t.id} setTxEditingId={setTxEditingId} categoryRules={categoryRules} setCategoryRules={setCategoryRules} setSyncedTransactions={setSyncedTransactions} onDelete={deleteTransaction}/>
))}
{txLimit<filteredTransactionCount&&(
<div style={{textAlign:"center",padding:"12px 0 4px"}}>
<button onClick={e=>{e.stopPropagation();setTxLimit(v=>v+90);}} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:8,padding:"7px 20px",color:C.t3,fontSize:12,fontWeight:600,cursor:"pointer"}}>Load more</button>
</div>
)}
</div>
<div style={{fontSize:11,color:C.t4,marginBottom:8}}>
{`Showing ${Math.min(txLimit,filteredTransactionCount)} of ${filteredTransactionCount} transactions`}
</div>
{categoryRules.length>0&&(
<div style={{marginTop:16}}>
<div onClick={()=>setShowRules(v=>!v)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer",marginBottom:8}}>
<div style={{fontSize:11,color:C.t4,fontWeight:700,textTransform:"uppercase",letterSpacing:".08em"}}>Categorisation Rules<span style={{background:C.border,color:C.t3,borderRadius:10,padding:"1px 8px",marginLeft:6,fontSize:10}}>{categoryRules.length}</span></div>
<span style={{color:C.t4,fontSize:13,display:"inline-block",transform:showRules?"rotate(180deg)":"rotate(0deg)",transition:"transform .2s"}}>▾</span>
</div>
{showRules&&categoryRules.map(r=>(
<div key={r.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 10px",background:C.bg,border:`1px solid ${C.border}`,borderRadius:8,marginBottom:4}}>
<div>
<div style={{fontSize:12,fontWeight:600,color:C.t1}}>{r.matchValue||r.merchant}</div>
<div style={{fontSize:10,color:CAT_COLORS[r.ledgerlyCategory]||C.t3,marginTop:1,display:'flex',alignItems:'center',gap:6}}>
→ {r.ledgerlyCategory}
{r.matchField==='description'&&<span style={{fontSize:9,background:C.border,color:C.t4,borderRadius:4,padding:'1px 5px'}}>desc</span>}
</div>
</div>
<button onClick={()=>setCategoryRules(prev=>prev.filter(x=>x.id!==r.id))} style={{background:"none",border:"none",color:C.t5,cursor:"pointer",fontSize:16}}>×</button>
</div>
))}
</div>
)}
{Object.keys(akahuAccountMap).length>0&&(
<div style={{marginTop:16}}>
<div onClick={()=>setShowAccountMap(v=>!v)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer",marginBottom:8}}>
<div>
<div style={{fontSize:11,color:C.t4,fontWeight:700,textTransform:"uppercase",letterSpacing:".08em"}}>Account Mapping<span style={{background:C.border,color:C.t3,borderRadius:10,padding:"1px 8px",marginLeft:6,fontSize:10}}>{Object.keys(akahuAccountMap).length}</span></div>
<div style={{fontSize:10,color:C.t5,marginTop:4}}>Changes apply on your next sync.</div>
</div>
<span style={{color:C.t4,fontSize:13,display:"inline-block",transform:showAccountMap?"rotate(180deg)":"rotate(0deg)",transition:"transform .2s"}}>▾</span>
</div>
{showAccountMap&&(
<div>
<div style={{fontSize:11,color:C.t4,marginBottom:10,lineHeight:1.5}}>Set how each connected account is treated. New accounts default to Everyday until you change them.</div>
{Object.entries(akahuAccountMap).filter(([,cfg])=>cfg.isLive).map(([id,cfg])=>{
const setting=accountSettings[id]||{};
const effectiveTreat=setting.treat||cfg.treat||'transactions';
const opt=TREAT_OPTIONS.find(o=>o.key===effectiveTreat);
const linkedLiabilities=liabilities.filter(l=>l.akahuAccountId===id);
return(
<div key={id} style={{padding:"10px 12px",background:C.bg,border:`1px solid ${C.border}`,borderRadius:10,marginBottom:6}}>
<div style={{fontSize:12,fontWeight:700,color:C.t1,marginBottom:6}}>{cfg.name}</div>
<select className="fi" value={effectiveTreat} onChange={e=>setAccountSettings(prev=>({...prev,[id]:{...prev[id],treat:e.target.value}}))} style={{padding:'7px 10px',fontSize:13,marginBottom:6}}>
{TREAT_OPTIONS.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}
</select>
{opt&&<div style={{fontSize:10,color:C.t5,marginBottom:6,lineHeight:1.4}}>{opt.desc}</div>}
{(effectiveTreat==='sinking'||effectiveTreat==='savings')&&(
<div>
<label style={{fontSize:10,color:C.t3,display:'block',marginBottom:3}}>{effectiveTreat==='sinking'?'What is this money for?':'Category for deposits'}</label>
<select className="fi" value={setting.depositCategory||cfg.depositCategory||(effectiveTreat==='savings'?'Savings Goal':'')} onChange={e=>setAccountSettings(prev=>({...prev,[id]:{...prev[id],depositCategory:e.target.value}}))} style={{padding:'7px 10px',fontSize:13}}>
{effectiveTreat==='sinking'&&<option value=''>— choose a category —</option>}
{EXPENSE_CATS.map(c=><option key={c} value={c}>{c}</option>)}
</select>
</div>
)}
{linkedLiabilities.length>0&&<div style={{fontSize:10,color:C.cyan,marginTop:6}}>Linked liability: {linkedLiabilities.map(l=>l.label).join(", ")}</div>}
<div style={{fontSize:9,color:C.t5,marginTop:6}}>{id}</div>
</div>
);
})}
{liabilities.filter(l=>l.akahuAccountId&&!akahuAccountMap[l.akahuAccountId]).map(l=>(
<div key={l.id} style={{padding:"7px 10px",background:"rgba(251,113,133,.06)",border:`1px solid rgba(251,113,133,.3)`,borderRadius:8,marginBottom:4}}>
<span style={{fontSize:12,fontWeight:600,color:C.red}}>⚠ {l.label}</span>
<div style={{fontSize:10,color:C.t4,marginTop:2}}>Linked to an account that no longer appears in synced data — this link is likely stale.</div>
</div>
))}
</div>
)}
</div>
)}
</>
)}
</>}
<div style={{marginTop:24,paddingTop:20,borderTop:`1px solid ${C.border}`}}>
<div style={{fontSize:11,color:C.t4,fontWeight:700,textTransform:'uppercase',letterSpacing:'.08em',marginBottom:4}}>Backup</div>
<div style={{fontSize:10,color:C.t5,marginBottom:10,lineHeight:1.5}}>All your data lives on this device only. Export a copy regularly — if you clear your browser data or lose this phone, there is no other copy.</div>
<div style={{display:'flex',gap:8}}>
<button onClick={exportData} className="rb" style={{flex:1,padding:'9px 12px',fontSize:12,display:'flex',alignItems:'center',justifyContent:'center',gap:6}}>
<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
Export backup
</button>
<input ref={importFileRef} type="file" accept="application/json,.json" onChange={handleImportFile} style={{display:'none'}}/>
<button onClick={()=>importFileRef.current&&importFileRef.current.click()} className="rb" style={{flex:1,padding:'9px 12px',fontSize:12,display:'flex',alignItems:'center',justifyContent:'center',gap:6}}>
<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
Import backup
</button>
</div>
</div>
{AKAHU_ENABLED&&(()=>{
void lastSynced;void syncedTransactions;
const storageUsed=Object.keys(localStorage).filter(key=>key.startsWith('ft_')).reduce((total,key)=>{const item=localStorage.getItem(key);return total+(item?new Blob([item]).size:0);},0);
const storageMB=(storageUsed/(1024*1024)).toFixed(1);
const storagePct=Math.min((storageUsed/(5*1024*1024))*100,100);
return(
<div style={{marginTop:32,paddingBottom:32,marginBottom:16}}>
<div style={{fontSize:10,color:C.t4,marginBottom:4}}>Storage: {storageMB}MB / 5MB</div>
<div style={{height:3,background:C.border,borderRadius:2,overflow:"hidden"}}>
<div style={{height:"100%",width:`${storagePct}%`,background:storagePct>80?C.red:storagePct>60?C.amber:C.green,borderRadius:2,transition:"width .5s ease"}}/>
</div>
</div>
);
})()}
</>}

{view==="mortgage"&&<MortgageWidget loanCfg={mortgageLoanCfg} setLoanCfg={setMortgageLoanCfg} portions={mortgagePortions} setPortions={setMortgagePortions} displayPeriod={displayPeriod} akahuBalances={akahuBalances} syncedTransactions={syncedTransactions} freedomPlan={freedomPlan} assets={assets} liabilities={liabilities}/>}
{view==="networth"&&<NetWorthWidget lastSynced={lastSynced} assets={assets} setAssets={setAssets} liabilities={liabilities} setLiabilities={setLiabilities} snapshots={networthSnapshots} setSnapshots={setNetworthSnapshots} setSnapshotSkipMonth={setSnapshotSkipMonth} akahuBalances={akahuBalances} syncedTransactions={syncedTransactions} entries={entries} freedomMapCfg={freedomMapCfg} setFreedomMapCfg={setFreedomMapCfg} retirementCfg={retirementCfg} setRetirementCfg={setRetirementCfg} kiwisaverCfg={kiwisaverCfg} setKiwisaverCfg={setKiwisaverCfg} mortgagePortions={mortgagePortions} mortgageLoanCfg={mortgageLoanCfg} upcomingPayments={upcomingPayments} akahuAccountMap={akahuAccountMap} displayPeriod={displayPeriod} actualsMode={actualsMode} actualsOffset={actualsOffset} inflationHistory={inflationHistory} setInflationHistory={setInflationHistory} investmentMilestones={investmentMilestones} setInvestmentMilestones={setInvestmentMilestones}/>}
{view==="goals"&&<GoalsWidget entries={entries} displayPeriod={displayPeriod} goals={goals} setGoals={setGoals} akahuBalances={akahuBalances}/>}

</div>

<nav className="bnav">
{[
{v:"dashboard",label:"Overview",icon:<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>},
{v:"entries",label:"Entries",icon:<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>},
{v:"mortgage",label:"Mortgage",icon:<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>},
{v:"networth",label:"Net Worth",icon:<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>},
{v:"goals",label:"Goals",icon:<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>},
].map(({v,label,icon})=>(
<button key={v} className="bnav-btn" onClick={()=>setView(v)} style={{color:view===v?C.green:C.t4}}>
<span>{icon}</span>
<div>{label}</div>
</button>
))}
</nav>
</div>
);
}
