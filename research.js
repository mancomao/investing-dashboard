/* Pure financial calculations plus browser-only research panels. No network or storage. */
(function(root){
"use strict";
const finite=Number.isFinite;
const divide=(a,b)=>finite(a)&&finite(b)&&b>0?a/b:null;
function irr(cap,cash,payout,growth,dilution,exitYield,n){
  if(![cap,cash,payout,growth,dilution,exitYield,n].every(finite)||cap<=0||cash<=0||payout<0||payout>1||
    growth<=-1||dilution<=-1||exitYield<=0||!Number.isInteger(n)||n<1||n>100)return null;
  const f=(1+growth)/(1+dilution);
  const terminal=cash*f**n/exitYield;
  const distributions=Array.from({length:n},(_,t)=>cash*payout*f**t);
  if(!finite(terminal)||!distributions.every(finite))return null;
  const pv=rate=>{let v=terminal;for(let t=n-1;t>=0;t--)v=(v+distributions[t])/(1+rate);return v;};
  let lo=-.999999,hi=1;
  while(pv(hi)>cap&&hi<1e6)hi*=2;
  if(pv(lo)<cap||pv(hi)>cap)return null;
  for(let i=0;i<100;i++){const mid=(lo+hi)/2;if(pv(mid)>cap)lo=mid;else hi=mid;}
  return (lo+hi)/2;
}
function requiredGrowth(cap,cash,rate){
  if(![cap,cash,rate].every(finite)||cap<=0||cash<=0||rate<=0)return null;
  const g=rate-cash/cap;
  return finite(g)&&g> -1?g:null;
}
function benchmark(row, observations){
  const currency=row.usd?"USD":"CNY";
  const candidates=(observations||[]).filter(b=>b.currency===currency&&b.date<=row.date&&finite(b.yield));
  const b=candidates.sort((a,b)=>b.date.localeCompare(a.date))[0];
  return b?{...b,sameDay:b.date===row.date}:null;
}
function portfolio(input, rows){
  if(!finite(input.cash)||input.cash<0||!Array.isArray(input.positions))throw Error("cash / positions");
  const merged=new Map();
  for(const p of input.positions){
    if(typeof p.code!=="string"||!p.code||!finite(p.weight)||p.weight<0)throw Error("code / weight");
    const key=(p.board||"")+":"+p.code;
    if(merged.has(key))throw Error("Duplicate position; combine its weight first");
    merged.set(key,p);
  }
  const positions=[...merged.values()], total=input.cash+positions.reduce((s,p)=>s+p.weight,0);
  if(Math.abs(total-1)>1e-6)throw Error("Weights including cash must sum to 1");
  const sectors=Object.create(null),factors=Object.create(null), unknown=[], missingShocks=[];let loss=0;
  for(const p of positions){
    const candidates=rows.filter(r=>r.code===p.code&&(!p.board||r.board===p.board));
    const r=candidates.length===1?candidates[0]:null;
    const industry=p.industry||r?.industry||"Unknown";
    sectors[industry]=(sectors[industry]||0)+p.weight;
    if(!r)unknown.push(p.code);
    const tags=p.factors||[];
    if(!Array.isArray(tags)||tags.some(t=>typeof t!=="string"))throw Error("factors must be strings");
    for(const f of new Set(tags))factors[f]=(factors[f]||0)+p.weight;
    const shocks=input.shocks||{};
    const shock=Object.hasOwn(shocks,p.code)?shocks[p.code]:Object.hasOwn(shocks,industry)?shocks[industry]:shocks.all;
    if(!finite(shock))missingShocks.push(p.code);
    else {if(shock< -1||shock>10)throw Error("Shock outside range");loss+=p.weight*shock;}
  }
  const limits=input.limits||{}, breaches=[];
  for(const k of ["single","industry","factor"])if(limits[k]!=null&&(!finite(limits[k])||limits[k]<0||limits[k]>1))throw Error("Invalid limit");
  for(const p of positions)if(finite(limits.single)&&p.weight>limits.single)breaches.push(p.code);
  for(const [k,w] of Object.entries(sectors))if(finite(limits.industry)&&w>limits.industry)breaches.push(k);
  for(const [k,w] of Object.entries(factors))if(finite(limits.factor)&&w>limits.factor)breaches.push(k);
  const equity=1-input.cash,hhi=positions.reduce((s,p)=>s+p.weight*p.weight,0);
  return {equity,sectors,factors,unknown,missingShocks,stress:missingShocks.length?null:loss,
    coveredStress:loss,breaches,hhi,effective:divide(equity*equity,hhi),cash:input.cash};
}
function aiStress(sales,margin,assumptions){
  const {growth,marginDelta,tax,extraInvestment,years}=assumptions;
  if(![sales,margin,growth,marginDelta,tax,extraInvestment,years].every(finite)||sales<0||growth<=-1||
     tax<0||tax>1||extraInvestment<0||!Number.isInteger(years)||years<1||years>20)return null;
  const revenue=sales*(1+growth)**years,ebit=revenue*(margin+marginDelta);
  const nopat=x=>x>0?x*(1-tax):x;
  const incrementalCash=nopat(ebit)-nopat(sales*margin)-extraInvestment;
  return [revenue,ebit,incrementalCash].every(finite)?{revenue,ebit,incrementalCash}:null;
}
const escape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const zh=()=>typeof document!=="undefined"&&document.documentElement.lang!=="en";
const L=(z,e)=>zh()?z:e;
const percent=x=>finite(x)?(x*100).toFixed(2)+"%":"—";
const number=x=>finite(x)?x.toFixed(2):"—";
const box=(label,value)=>'<div><small>'+escape(label)+'</small><strong>'+escape(value)+'</strong></div>';
const grid=items=>'<div class="research-metrics">'+items.map(x=>box(...x)).join("")+'</div>';
const link=e=>e?.url&&/^https:\/\//.test(e.url)?'<a rel="noopener" target="_blank" href="'+escape(e.url)+'">'+escape([e.date,e.section].filter(Boolean).join(" · "))+'</a>':"—";
const names={restricted_cash:["受限现金及子公司调拨","Cash restrictions / transfers"],financial_assets:["金融资产真实性与可回收性","Financial asset recoverability"],
  receivable_aging:["应收账龄与期后回款","Aging / collections"],inventory_impairment:["库存及减值","Inventory / impairment"],
  customer_concentration:["客户集中与绑定","Customer concentration"],goodwill:["商誉与并购","Goodwill / acquisitions"],
  intangibles:["无形资产及资本化","Intangibles / capitalization"],debt_maturities:["债务到期及承诺支出","Maturities / commitments"]};
const states={pending:["待核实","Pending"],verified:["已核实","Verified"],concern:["存在疑点","Concern"],not_applicable:["不适用（有依据）","Not applicable (documented)"]};
const adjustmentNames={lease_principal:["筹资现金流中的租赁本金","Lease principal outside CFO"],minority_cash:["归属于少数股东的现金","Minority cash"],
  interest_outside_cfo:["未在经营现金流扣除的利息","Interest outside CFO"],maintenance_increment:["维护投入净调整","Maintenance adjustment"],
  working_capital_normalization:["营运资金正常化净调整","Working capital adjustment"],net_debt_cashflow:["净债务现金流（有符号）","Net debt cashflow (signed)"]};
const drafts=new Map();
function render(row,snapshot){
  const target=document.getElementById("body"),r=row.research||{},b=benchmark(row,snapshot.benchmarks);
  const proxy=finite(row.fcf)&&finite(row.medianFCF)?Math.min(row.fcf,row.medianFCF):null;
  const proxyYield=divide(proxy,row.cap),verifiedYield=r.cashYield;
  target.innerHTML='<h3>'+L("买入价格对应多少回报？","What return does the purchase price imply?")+'</h3><p>'+L("本标签页金额单位：","Amounts throughout this tab: ")+(row.usd?"USD 100m":"CNY 100m")+'</p>'+grid([
    [L("盈利收益率（TTM 归母）","TTM earnings yield"),percent(r.earningsYield)],
    [L("双期较低现金收益率 · 代理值","Lower FCF yield · proxy"),percent(proxyYield)],
    [L("已核实可分配现金收益率","Reviewed equity cash yield"),percent(verifiedYield)],
    [row.usd?L("美股股息率待核","US dividend yield pending"):L("A 股税前股息率","A-share gross dividend yield"),percent(row.owners?.divYield)],
    [L("净回购收益率 · 扣股权融资","Net buyback yield · after issuance"),percent(r.netBuybackYield)],
    [L("股东净分配收益率","Net shareholder distribution yield"),percent(r.shareholderYield)]])+
    '<p class="copy">'+L("盈利、现金流和分红属于不同环节，不能相加。股东净分配＝现金分红＋已核实回购现金－发行普通股收到的现金，分母为同日可比市值。回购用途、稀释与窗口须另核实。缺失值不视为零。","Earnings, FCF and dividends overlap; do not add them. Net distributions = dividends + verified repurchase cash − common equity issuance cash, divided by comparable cap. Check purpose, dilution and matching windows. Missing is unknown.")+'</p>'+link(r.shareholderEvidence)+
    '<h3>'+L("同币种利率对照","Same-currency yield comparison")+'</h3>'+grid([
      [L("国债收益率","Government yield"),b?percent(b.yield):"—"],
      [L("观察日期 / 期限","Observation / tenor"),b?b.date+" · "+b.tenor:"—"],
      [L("代理现金收益率减国债","Proxy FCF yield less government yield"),b?.sameDay&&finite(proxyYield)?percent(proxyYield-b.yield):"—"],
      [L("已核实现金收益率减国债","Reviewed equity yield less government yield"),b?.sameDay&&finite(verifiedYield)?percent(verifiedYield-b.yield):"—"]])+
    '<p class="copy">'+L("这只是收益率差，并非已估计的股权风险溢价。同日利率缺失时不计算差值；不同币种不交叉比较。","A yield spread is not an estimated equity risk premium. Spreads require a same-day, same-currency rate.")+(b&&!b.sameDay?L(" 当前仅有较早参考观察。"," Only an older observation is available."):"")+' '+link(b)+'</p>'+
    '<h3>'+L("资产质量与可分配现金","Asset quality & distributable cash")+'</h3>'+grid([
      [L("现金等价物扣估算债务","CCE less estimated debt"),number(row.netCash)],
      row.usd?[L("模型估算债务","Model debt"),number(row.screenDebt)]:
        [L("货币资金扣估算债务","Book cash less estimated debt"),number(row.bookNet)],
      [L("商誉 / 总资产","Goodwill / assets"),percent(r.goodwillRatio)],
      [L("无形资产 / 总资产","Intangibles / assets"),percent(r.intangibleRatio)]])+
    '<p class="copy">'+L("金额单位沿用本公司页面。账面比例与净现金不证明资产真实可用；须结合附注与权利归属。","Amounts use this company’s displayed unit. Ratios and net cash do not establish recoverability or ownership.")+'</p>'+
    '<table><thead><tr><th>'+L("核查项","Check")+'</th><th>'+L("状态 / 证据","Status / evidence")+'</th></tr></thead><tbody>'+
    Object.entries(names).map(([k,n])=>{const c=(r.assets||[]).find(x=>x.key===k)||{status:"pending"};return '<tr><td>'+L(...n)+'</td><td>'+L(...states[c.status])+' '+link(c)+(c.basis?'<br>'+escape(c.basis):"")+'</td></tr>';}).join("")+'</tbody></table>'+
    '<details><summary>'+L("从合并自由现金流到普通股可分配现金","Bridge from consolidated FCF to common equity cash")+'</summary><p>'+L("本期合并自由现金流：","Current consolidated FCF: ")+number(row.fcf)+'</p><ul>'+
    Object.entries(adjustmentNames).map(([k,n])=>'<li>'+L(...n)+'：'+number(r.cashAdjustments?.[k]?.value)+' '+link(r.cashAdjustments?.[k])+'</li>').join("")+'</ul><p>'+L("已核实可分配现金：","Reviewed equity cash: ")+number(r.cash)+L("。前五项从 FCF 扣除，净债务现金流另加。零调整也需要证据。资本化与维护投入应先消除重复。",". Deduct the first five adjustments and add net debt cashflow. Zero adjustments require evidence. Reconcile overlap in capitalized and maintenance spending first.")+'</p></details>'+
    '<section id="returnLab"></section>';
  returnLab(row,proxy);
}
function returnLab(row,proxy){
  const target=document.getElementById("returnLab"),reviewed=row.research?.cash;
  const initial=drafts.get(row.code)||[reviewed??proxy,0,0,50,10,10];
  const labels=[L("首年普通股现金","Year-one equity cash")+(row.usd?" · USD 100m":" · CNY 100m"),L("现金年增长 %","Annual cash growth %"),
    L("股数年变化 %（负值为净减股）","Annual share change % (negative = net reduction)"),L("现金分红比例 %","Cash payout %"),L("退出现金收益率 %","Exit cash yield %"),L("要求回报 %","Required return %")];
  target.innerHTML='<h3>'+L("隐含持有回报 · 情景试算","Implied holding returns · scenarios")+'</h3><p>'+L("默认值为示例假设；现金起点为","Defaults are illustrative; cash starts from ")+(finite(reviewed)?L("已核实本期现金，仍需估计未来持续性。","reviewed current cash; persistence remains an assumption."):L("未经调整的双期较低 FCF，不是股东现金预测。","unadjusted lower FCF, not a forecast of distributable cash."))+'</p>'+
    '<div class="assumptions">'+labels.map((l,i)=>'<label>'+l+'<input type="number" step="any" data-return="'+i+'" value="'+(finite(initial[i])?initial[i]:"")+'"></label>').join("")+'</div><div id="returnResults" aria-live="polite"></div>'+
    '<p class="copy">'+L("初始成本为当前可比市值。每股现金按（1＋总现金增长）÷（1＋股数变化）增长；每年只计分红比例对应现金，退出价值按下一年每股现金除以退出收益率。未分配现金不另加；增长、分配和回购的资金来源需自洽。回购仅通过股数体现，不能再加一次回购收益率。未计税费。","Cost is current comparable cap. Per-share cash grows by (1 + total cash growth) / (1 + share change). Annual distributions use payout; exit uses next-year per-share cash / exit yield. Retained cash is not added separately. Growth, payouts and repurchases require consistent funding. Repurchases enter through share count only. Taxes and costs excluded.")+'</p>';
  const update=()=>{
    const els=[...target.querySelectorAll("input")],v=els.map(e=>e.value.trim()===""?NaN:e.valueAsNumber);
    const [cash,g,d,p,exit,required]=v.map((x,i)=>i?x/100:x);
    const out=document.getElementById("returnResults");
    if(!v.every(finite)||!finite(row.cap)||row.cap<=0||cash<=0||g<=-1||d<=-1||p<0||p>1||exit<=0||required<=0){out.textContent=L("请填写有效假设；缺少可比市值或正现金时不计算。","Enter valid assumptions. A positive cash input and comparable cap are required.");return;}
    drafts.set(row.code,v);
    const implied=requiredGrowth(row.cap,cash,required);
    out.innerHTML=grid([[L("零增长、全部分配价值","No-growth full-payout value"),number(cash/required)],
      [L("全分配模型所需永续增长","Required growth · full payout"),percent(implied)]])+
      (implied===null?'<p>'+L("当前输入下，全分配永续模型没有有效增长解（增长须大于 −100%）。","The full-payout perpetuity has no valid growth solution for these inputs (growth must exceed −100%).")+'</p>':"")+
      '<table><thead><tr><th>'+L("持有期","Holding period")+'</th><th>IRR</th><th>'+L("较要求回报（百分点）","vs. required (pp)")+'</th></tr></thead><tbody>'+[3,5,10].map(n=>{const r=irr(row.cap,cash,p,g,d,exit,n);return '<tr><td>'+n+L(" 年"," years")+'</td><td>'+percent(r)+'</td><td>'+(finite(r)?((r-required)*100).toFixed(2):"—")+'</td></tr>';}).join("")+'</tbody></table>'+
      '<h4>'+L("五年 IRR：现金增长 × 退出收益率","5Y IRR: cash growth × exit yield")+'</h4><table><thead><tr><th>'+L("年增长","Growth")+'</th>'+[-.02,0,.02].map(x=>'<th>'+percent(exit+x)+'</th>').join("")+'</tr></thead><tbody>'+[-.05,0,.05].map(x=>'<tr><td>'+percent(g+x)+'</td>'+[-.02,0,.02].map(y=>'<td>'+percent(irr(row.cap,cash,p,g+x,d,exit+y,5))+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
  };
  target.oninput=update;update();
}
function renderAI(row){
  const target=document.getElementById("body"),a=row.research?.ai;
  target.innerHTML='<h3>'+L("AI 如何改变这门生意的现金流？","How does AI change the business cash flows?")+'</h3><p>'+L("金额单位：","Amounts: ")+(row.usd?"USD 100m":"CNY 100m")+'</p><p>'+L("依次核查客户是否仍愿意付费、产品是否被替代、定价权、成本节约能否留存、额外维护和算力投入、壁垒及技术更新速度。结论需要公司披露与客户证据，不按行业标签自动打分。","Check willingness to pay, substitution, pricing, retained cost savings, recurring compute and maintenance investment, moats and refresh cycles. Industry labels do not establish an AI thesis.")+'</p>'+
    (a?'<dl>'+[[L("作用机制","Mechanism"),a.mechanism],[L("反证","Counterevidence"),a.counterevidence],[L("复核触发条件","Review trigger"),a.trigger]].map(([k,v])=>'<dt>'+k+'</dt><dd>'+escape(v)+'</dd>').join("")+'</dl>'+link(a):'<p class="guide">'+L("本公司尚无已核实的 AI 冲击判断。下方为独立压力试算。","No reviewed AI impact thesis for this company. The following is an independent stress test.")+'</p>')+
    '<div class="assumptions">'+[[L("收入年变化 %","Annual revenue change %"),0],[L("经营利润率变化（百分点）","Margin change (pp)"),0],
    [L("税率 %（示例）","Tax % (example)"),25],[L("目标年额外现金投入","Extra cash investment in target year"),0],[L("目标年数","Years"),3]].map(([l,v])=>'<label>'+l+'<input type="number" step="any" value="'+v+'"></label>').join("")+'</div><div id="aiResults" aria-live="polite"></div>'+
    '<p class="copy">'+L("固定当前收入与利润率作对照；收入按年变化，利润率变化一次性作用于目标年。现金变化＝税后经营利润变化－目标年额外现金投入。未包含完整营运资本、融资、权益桥接，不能视为 DCF 估值。亏损不计即时税收抵减。","Compares with flat current revenue and margin. Revenue compounds; the margin shift applies in the target year. Cash change = change in NOPAT − extra target-year cash investment. Working capital, financing and equity adjustments are incomplete; this is not a DCF valuation. No immediate tax benefit for losses.")+'</p>';
  const update=()=>{const v=[...target.querySelectorAll("input")].map(e=>e.value.trim()===""?NaN:e.valueAsNumber);
    const s=aiStress(row.sales,row.margin,{growth:v[0]/100,marginDelta:v[1]/100,tax:v[2]/100,extraInvestment:v[3],years:v[4]});
    document.getElementById("aiResults").innerHTML=s?grid([[L("目标年收入","Target-year revenue"),number(s.revenue)],["EBIT",number(s.ebit)],[L("现金变化（局部压力）","Cash change (partial stress)"),number(s.incrementalCash)]]):L("输入或经营数据不足。","Invalid inputs or insufficient operating data.");};
  target.oninput=update;update();
}
let portfolioState={cash:"100",single:"",industry:"",factor:"",shock:"",positions:[]};
function openPortfolio(rows){
  let dialog=document.getElementById("portfolioResearch");
  if(!dialog){dialog=document.createElement("dialog");dialog.id="portfolioResearch";document.body.append(dialog);}
  const numberField=(key,z,e)=>'<label>'+L(z,e)+'<input type="number" step="any" data-portfolio="'+key+'" value="'+escape(portfolioState[key])+'"></label>';
  dialog.innerHTML='<form method="dialog"><button>'+L("关闭","Close")+'</button></form><h2>'+L("本机组合风险","Local portfolio risk")+'</h2><p>'+L("数据仅在当前页面内存中使用，不上传、不自动保存。现金加持仓须为净资产的 100%。仅支持无杠杆多头。基金请拆成穿透持仓，避免与直接持股重复。共同因子用逗号分隔。","Inputs remain in this page’s memory with no upload or automatic saving. Cash plus holdings must equal 100% of NAV. Unlevered long-only. Enter fund look-through holdings without duplicating direct holdings. Separate shared factors with commas.")+'</p><div class="assumptions">'+
    numberField("cash","现金占比 %","Cash %")+numberField("single","本人单股上限 %（可空）","Your single-name limit % (optional)")+
    numberField("industry","本人行业上限 %（可空）","Your industry limit % (optional)")+numberField("factor","本人共同因子上限 %（可空）","Your shared-factor limit % (optional)")+
    numberField("shock","统一价格压力 %（可空）","Market price shock % (optional)")+'</div><div class="grid"><table><thead><tr>'+[L("证券代码","Ticker"),L("净资产占比 %","NAV %"),L("行业（可留空匹配）","Industry (optional)"),L("共同因子","Shared factors"),L("个股压力 %","Security shock %"),""].map(t=>'<th>'+t+'</th>').join("")+'</tr></thead><tbody id="portfolioHoldings"></tbody></table></div><button type="button" id="addHolding" class="outline">'+L("添加持仓","Add holding")+'</button> <button type="button" id="calculatePortfolio" class="outline">'+L("计算风险","Calculate risk")+'</button><p>'+L("个股压力覆盖统一压力；未设置压力的持仓不会按零损失处理。未匹配证券或行业仍保留其权重。压力只计算指定的价格变化，不估计现金购买力、未来分红或税费。","Security shocks override the market shock. Missing shocks are unknown. Unmatched holdings retain their weight. Stress covers supplied price changes, not cash purchasing power, future dividends or costs.")+'</p><div id="portfolioResults" aria-live="polite"></div>';
  const add=p=>{const tr=document.createElement("tr");tr.innerHTML=["code","weight","industry","factors","shock"].map(k=>'<td><input aria-label="'+k+'" data-holding="'+k+'" '+(["weight","shock"].includes(k)?'type="number" step="any"':'type="text"')+' value="'+escape(p[k]||"")+'"></td>').join("")+'<td><button type="button" aria-label="Remove">×</button></td>';tr.querySelector("button").onclick=()=>{tr.remove();remember();};document.getElementById("portfolioHoldings").append(tr);};
  const remember=()=>{for(const el of dialog.querySelectorAll("[data-portfolio]"))portfolioState[el.dataset.portfolio]=el.value;portfolioState.positions=[...dialog.querySelectorAll("#portfolioHoldings tr")].map(tr=>Object.fromEntries([...tr.querySelectorAll("input")].map(el=>[el.dataset.holding,el.value])));};
  portfolioState.positions.forEach(add);dialog.oninput=remember;
  document.getElementById("addHolding").onclick=()=>{add({});remember();};
  document.getElementById("calculatePortfolio").onclick=()=>{const out=document.getElementById("portfolioResults");try{
    remember();
    const optional=v=>v.trim()===""?null:Number(v)/100;
    const input={cash:optional(portfolioState.cash),limits:Object.fromEntries(["single","industry","factor"].map(k=>[k,optional(portfolioState[k])])),positions:[],shocks:{}};
    if(portfolioState.shock!=="")input.shocks.all=optional(portfolioState.shock);
    for(const p of portfolioState.positions){input.positions.push({code:p.code.trim(),weight:optional(p.weight),industry:p.industry.trim()||undefined,factors:p.factors.split(/[,，]/).map(s=>s.trim()).filter(Boolean)});if(p.shock!=="")input.shocks[p.code.trim()]=optional(p.shock);}
    const p=portfolio(input,rows);
    out.innerHTML=grid([[L("现金","Cash"),percent(p.cash)],[L("权益暴露","Equity"),percent(p.equity)],[L("等效等权持仓数","Effective equity positions"),number(p.effective)],
      [L("组合压力影响","Portfolio price stress"),percent(p.stress)]])+
      '<p>'+L("超限项：","Limit breaches: ")+escape(p.breaches.join(", ")||L("已设定上限内；未设上限的维度不判断","Within supplied limits; unset limits are not assessed"))+'</p>'+
      '<p>'+L("未匹配证券：","Unmatched securities: ")+escape(p.unknown.join(", ")||"—")+'</p><p>'+L("缺少压力假设：","Missing shocks: ")+escape(p.missingShocks.join(", ")||"—")+'</p>'+
      '<h3>'+L("行业暴露","Industry exposure")+'</h3>'+grid(Object.entries(p.sectors).map(([k,v])=>[k,percent(v)]))+
      '<h3>'+L("共同因子暴露（可重叠，不求和）","Shared factor exposure (overlapping)")+'</h3>'+grid(Object.entries(p.factors).map(([k,v])=>[k,percent(v)]));
  }catch(e){out.textContent=L("输入有误：","Invalid input: ")+e.message;}};
  dialog.showModal();
}
const api={irr,requiredGrowth,benchmark,portfolio,aiStress,render,renderAI,openPortfolio};
root.Research=api;
if(typeof module!=="undefined")module.exports=api;
})(globalThis);
