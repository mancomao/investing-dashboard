"use strict";
// Cash screens are separate from the existing quality and price rankings.
const views={
  value:["综合价值","全部","value",0], quality:["优质企业","质量初筛","median_roic",0],
  cash:["低预期与真实现金流","高现金流低预期","cash",3],
  hk:["港股 · 静瑞思路","全部港股","cap",3], dcf:["DCF 估值","同日 DCF","base",1],
  flat:["待估复核","可补估","code",1], returns:["回报与风险","全部","value",5]
};
let view="value", hurdle=.06, useBook=false, flatSales=false, usCash=false;
function resetCash(){hurdle=.06;useBook=false;flatSales=false;}
const lowerYield=r=>Number.isFinite(r.cashYield)&&Number.isFinite(r.medianYield)?Math.min(r.cashYield,r.medianYield):null;
const netAmount=r=>useBook&&!r.usd?r.bookNet:r.netCash;
const requiredMargin=r=>flatSales?r.flatMargin:r.cashImplied;
const usCoverage=r=>r.usd && r.method==="dcf" && r.modelDate===r.date && r.cap>0 && !!r.source &&
  Number.isFinite(r.marginAnchor) && Number.isFinite(r.positive) && lowerYield(r)!=null;
const usContinuity=r=>usCoverage(r) && r.history.length===5 && r.history.every(h=>h[2]>0) &&
  r.positive>=4 && r.fcf>0 && r.margin>=r.marginAnchor/2 && r.cfo>0 &&
  Number.isFinite(r.screenDebt) && r.screenDebt>=0 && r.screenDebt<=3*r.cfo;
const cashTTM=r=>(r.usd?usContinuity(r):r.cashEligible) && r.cashYield>=hurdle;
const cashBoth=r=>cashTTM(r) && r.medianYield>=hurdle;
const cashPositive=r=>cashBoth(r) && netAmount(r)>0;
const fitsHistory=(r,margin)=>Number.isFinite(margin)&&Number.isFinite(r.marginAnchor)&&margin<=r.marginAnchor;
const cashPass=r=>cashPositive(r)&&fitsHistory(r,requiredMargin(r));
const cashSteps={"TTM 达标":cashTTM,"双期达标":cashBoth,"净现金为正":cashPositive,"高现金流低预期":cashPass};
const cashGroups={
  "全部 A 股":r=>!r.usd,"质量初筛":r=>r.quality,...cashSteps,
  "高分红正现金流":r=>r.cashEligible && lowerYield(r)>0 && r.owners?.divYield>=.03,
  "零增长仍低估":r=>cashPositive(r) && r.power>r.cap && fitsHistory(r,r.flatMargin),
  "现金流陷阱待查":r=>cashTTM(r) && (Number.isFinite(r.medianYield)&&r.medianYield<hurdle ||
    Number.isFinite(netAmount(r))&&netAmount(r)<=0 || r.owners?.divYield>lowerYield(r)&&lowerYield(r)>0)
};
const usCashGroups={
  "全部美股":r=>r.usd,"现金持续性":usContinuity,...cashSteps,
  "零增长覆盖市值":r=>usCoverage(r)&&r.power>=r.cap,
  "现金流为负":r=>r.fcf<0||r.medianFCF<0
};
function setView(name,update=true,usd=false){
  if(name==="us"){name="cash";usd=true;}
  if(name==="hk"&&!snapshot.hkDate)name="value";
  view=Object.hasOwn(views,name)?name:"value";
  usCash=view==="cash"&&usd;
  [,active,$("sort").value,tab]=views[view];
  if(usCash)active="全部美股";
  if(update){
    const url=new URL(location.href);
    if(view==="value")url.searchParams.delete("view");else url.searchParams.set("view",view);
    if(usCash)url.searchParams.set("market","us");else url.searchParams.delete("market");
    url.searchParams.delete("code");
    try{history.replaceState(null,"",url);}catch{} // Offline copies
  }
}
function openUSCash(keepQuery=false){
  for(const k of ["board","route","industry"])$(k).value="";
  if(!keepQuery)$("query").value="";
  setView("us");
  render(false);
}
function openHK(keepQuery=false){
  for(const k of ["board","route","industry"])$(k).value="";
  if(!keepQuery)$("query").value="";
  setView("hk");
  render(false);
}
const hkGroups={
  "全部港股":r=>r.hk, "双期有数据":r=>lowerYield(r)!=null,
  "双期至少 6%":r=>lowerYield(r)>=.06,"零增长对照":r=>Number.isFinite(r.power),
  "三情景 DCF":r=>r.method==="dcf","现金消耗":r=>r.runway!=null,
  "金融分部":r=>r.finance,"A/H":r=>!!r.aCode,"证据待补":r=>!r.method&&!Number.isFinite(r.power)&&r.runway==null
};
function renderViews(){
  const lenses=$("lenses"), filters=$("cashFilters");
  const current=usCash?"us":view;
  const lens=(k,label)=>'<button data-view="'+k+'" aria-pressed="'+(k===current)+'">'+label+'</button>';
  lenses.innerHTML=Object.entries(views).filter(([k])=>k!=="hk"||snapshot.hkDate).map(([k,v])=>lens(k,t(v[0]))+
    (k==="cash"?lens("us",lang("美股 · 静瑞思路","US · Jingrui approach")):"")).join("");
  lenses.onclick=e=>{
    const next=e.target.dataset.view;
    if(next==="us")return openUSCash();
    if(next==="hk")return openHK();
    if(!next)return;
    if((next==="cash"&&usCash)||view==="hk"){
      for(const k of ["board","route","industry","query"])$(k).value="";
    }
    setView(next,true,!usCash&&!!selected?.usd);
    render(false);
  };
  $("presets").hidden=view!=="value";
  filters.hidden=view!=="cash";
  if(view==="hk")return hkGroups;
  if(view==="flat")return {
    "可补估":r=>!!r.flat, "股权试算":r=>!!r.flat?.equity,
    "仅经营价值":r=>!!r.flat&&!r.flat.equity,
    "证据待补":r=>!r.usd&&!r.method&&!r.flat&&!r.illustration,
    "示例校准":r=>!!r.illustration
  };
  if(view==="quality")return Object.fromEntries(["质量初筛","质量与回撤","经营承压","双重承压","轻资产观察","先查风险"].map(k=>[k,groups[k]]));
  if(view==="dcf"){
    const same=r=>r.method==="dcf"&&relative(r,1)!=null;
    return {"同日 DCF":same,"低于基准":r=>same(r)&&groups["低于基准"](r),"三项价格复核":r=>same(r)&&r.below,"专项研究":groups["专项研究"]};
  }
  if(view!=="cash")return groups;
  function choices(label,items,chosen,id){
    return '<div><span>'+label+'</span>'+items.map((v,i)=>'<button data-control="'+id+'" data-i="'+i+'" aria-pressed="'+(chosen===i)+'">'+v+'</button>').join("")+'</div>';
  }
  filters.innerHTML=choices(lang("市场","Market"),[lang("A 股","China A"),lang("美股","US"),...(snapshot.hkDate?[lang("港股","HK")]:[])],+usCash,"market")+
    choices(lang("双期收益率","Both yields"),["4%","6%","8%"],[.04,.06,.08].indexOf(hurdle),"yield")+
    (usCash?"":choices(lang("扣债前现金","Before debt"),[lang("现金及等价物","Cash equivalents"),lang("货币资金","Book cash")],+useBook,"net"))+
    choices(lang("反推利润率","Required margin"),[lang("基准路径","Base sales"),lang("收入不增长","Flat sales")],+flatSales,"sales")+
    '<p>'+lang("前六组逐步收窄，其余分组独立复核。门槛是研究假设。","The first six groups narrow the universe. Other checks are independent. Thresholds are assumptions.")+
    ' <button id="seeChecks">'+lang("查看规则与历史检验 ↗","Rules & historical check ↗")+'</button>'+
    ' <button id="compareCash">'+lang("并排比较本组 ↗","Compare this group ↗")+'</button></p>';
  $("compareCash").onclick=compareCash;
  filters.onclick=e=>{
    const {control,i}=e.target.dataset;
    if(!control)return;
    if(control==="market"&&i==="2")return openHK();
    if(control==="market"&&!!+i!==usCash){
      for(const k of ["board","route","industry","query"])$(k).value="";
      setView("cash",true,!!+i);render();return;
    }
    if(control==="yield")hurdle=[.04,.06,.08][i];
    if(control==="net")useBook=!!+i;
    if(control==="sales")flatSales=!!+i;
    render(false);
  };
  $("seeChecks").onclick=()=>{$("guide").showModal();$("cashGuide").scrollIntoView({block:"start"});};
  return usCash?usCashGroups:cashGroups;
}
function cashEvidence(r){
  let message;
  if(r.usd&&!usCoverage(r))message=lang("同期美股估值或财年证据待核。","US close, model or annual filings pending.");
  else if(r.usd&&!usContinuity(r))message=lang("现金持续性未通过，检查历年盈利、现金流和偿债负担。","Check the consistency of earnings, cash flows and debt coverage.");
  else if(!r.usd&&!r.quality)message=lang("质量初筛未通过或不适用。","Quality screen failed or is inapplicable.");
  else if(!r.usd&&!r.cashEligible)message=lang("同日可比模型或披露待核，不参与现金筛选。","Comparable model or filing pending. Excluded from the cash screen.");
  else if(lowerYield(r)==null)message=lang("现金流历史不全。","Incomplete cash history.");
  else if(!cashTTM(r))message=lang("TTM 现金收益率未达门槛。","TTM yield is below the threshold.");
  else if(!cashBoth(r))message=lang("仅近期达标，检查回款集中、库存释放和资本开支推迟。","Only TTM passes. Check collections, inventories and delayed capex.");
  else if(!cashPositive(r))message=netAmount(r)==null?lang("现金或债务待核。","Missing cash or debt."):lang("现金未超过估算债务。","Cash does not exceed estimated debt.");
  else if(!cashPass(r))message=requiredMargin(r)==null||r.marginAnchor==null?lang("反推利润率或历史基准待核。","Margin inputs unavailable."):lang("价格要求的利润率高于历史中位数。","Required margin exceeds the historical median.");
  else message=lang("通过当前现金流和预期检验。仍需核实现金归属、维持投入与分配。","Current cash and expectation tests pass. Verify ownership, maintenance and distributions.");
  const sensitive=!flatSales&&cashPass(r)&&r.flatMargin!=null&&!fitsHistory(r,r.flatMargin);
  return '<div class="evidence"><b>'+message+'</b>'+(sensitive?'<p class="caution">'+lang("收入不增长时无法通过，结论依赖扩张。","Fails with flat sales. The result relies on expansion.")+'</p>':'')+'</div>';
}
function margins(r){
  return '<h3>'+lang("今天的价格要求多高的经营利润率？","What operating margin does the price require?")+'</h3>'+
    metrics([[lang("当前 TTM","Current TTM"),pct(r.margin)],[lang("五年中位数","5Y median"),pct(r.marginAnchor)],
      [lang("基准路径所需","Base required"),pct(r.cashImplied)],[lang("收入不增长所需","Flat required"),pct(r.flatMargin)]])+
    '<p class="copy">'+(r.salesChange!=null?lang("基准模型显式期 "+r.forecastYears+" 年，期末收入较当前累计变化 "+pct(r.salesChange)+"。","Projected sales change over "+r.forecastYears+" years is "+pct(r.salesChange)+". "):"")+
    lang("基准路径保留预测现金流，反推稳定期 EBIT 利润率。收入不增长时按当前收入、基准税率与 WACC 反推，维持性投入等于折旧摊销。","The base case keeps forecast cash flows and solves for the terminal EBIT margin. Flat sales uses current revenue, base tax and WACC, with maintenance equal to D&A.")+'</p>';
}
const yieldText=v=>Number.isFinite(v)?fmt(100*v,2)+"%":"—";
const powerCoverage=r=>r.modelDate===r.date&&r.cap>0&&Number.isFinite(r.power)?r.power/r.cap:null;
const powerGap=r=>powerCoverage(r)==null?null:powerCoverage(r)-1;
function usScenario(r,margin,rate,cap){
  const p=r.powerInputs;
  if(!p||powerCoverage(r)==null||!(cap>0&&rate>0&&r.sales>0)||
     ![cap,rate,margin,r.sales,r.fcf,r.medianFCF,p.tax,p.excess,p.other,p.debt,p.claims,p.minority].every(Number.isFinite))return null;
  const profit=r.sales*margin*(1-p.tax), operating=profit/rate;
  const bridge=p.excess+p.other-p.debt-p.claims;
  const equity=Math.max(0,operating+bridge)*(1-p.minority);
  return {profit,operating,bridge,equity,coverage:equity/cap,ttm:r.fcf/cap,median:r.medianFCF/cap};
}
function usSummary(r){
  const p=r.powerInputs, base=usScenario(r,p?.margin,r.wacc,r.cap);
  const row=(label,value)=>'<div><small>'+label+'</small><strong>'+value+'</strong></div>';
  const header='<section class="usSummary"><div class="spread"><h3>'+lang("静瑞思路 · 美股现金流估值","Jingrui approach · US cash valuation")+'</h3>'+
    (usCash?'':'<a href="?view=cash&amp;market=us&amp;code='+encodeURIComponent(r.code)+'">'+lang("进入美股分组 ↗","US view ↗")+'</a>')+'</div>'+
    '<div class="usFigures">'+row(lang("近十二个月现金收益率","Trailing FCF yield"),yieldText(r.cashYield))+
    row(lang("三财年中位现金收益率","3Y median FCF yield"),yieldText(r.medianYield))+
    row(lang("零增长价值覆盖率","Flat-sales coverage"),pct(powerCoverage(r)))+'</div>';
  if(!base)return header+'<small>'+lang("完整试算参数待核。","Calculation inputs pending.")+'</small></section>';
  const flows=r.history.slice(0,3).map(h=>esc(h[0])+'　'+money(h[3])).join(' ／ ');
  return header+'<details id="usMath"><summary>'+lang("查看计算过程与试算","See calculations and test assumptions")+'</summary>'+
    '<p>'+lang("合并报表 · ","Consolidated · ")+unit(r)+' · '+esc(r.period)+' · '+link(r.source)+'</p>'+
    '<h4>'+lang("1　过去一年留下多少现金？","1　Trailing free cash flow")+'</h4>'+
    '<p>'+lang("经营现金流 − 现金资本开支","Operating cash flow − cash capex")+' = '+money(r.cfo)+' − '+money(r.capex)+' = '+money(r.fcf)+
      '<br>'+money(r.fcf)+' ÷ '+money(r.cap)+' = <b>'+yieldText(r.cashYield)+'</b></p>'+
    '<h4>'+lang("2　近三财年取中位数，再除以同一市值","2　Median annual FCF divided by the same market cap")+'</h4>'+
    '<p>'+flows+'<br>'+money(r.medianFCF)+' ÷ '+money(r.cap)+' = <b>'+yieldText(r.medianYield)+'</b></p>'+
    '<h4>'+lang("3　收入不增长，能支撑多少市值？","3　How much of the price can flat sales support?")+'</h4>'+
    '<p>'+lang("滚动收入 × 五年中位经营利润率 ×（1 − 模型税率）","TTM sales × 5Y median EBIT margin × (1 − model tax rate)")+
    '<br>'+money(r.sales)+' × '+yieldText(p.margin)+' × (1 − '+pct(p.tax)+') ≈ '+money(base.profit)+'</p>'+
    '<p>'+lang("超额现金 ＋ 非经营资产 − 债务 − 其他优先索取权","Excess cash + other assets − debt − other claims")+
    '<br>'+money(p.excess)+' + '+money(p.other)+' − '+money(p.debt)+' − '+money(p.claims)+' ≈ '+money(base.bridge)+'</p>'+
    '<p>'+lang("税后经营利润 ÷ WACC ＋ 净调整，负值归零后按归母比例折算。","After-tax operating profit / WACC plus adjustments, floored at zero and scaled to the parent share.")+
    '<br>'+money(base.profit)+' ÷ '+pct(r.wacc)+' + ('+money(base.bridge)+') ≈ '+money(base.operating+base.bridge)+
    (p.minority?' · '+lang("归母比例 ","Parent share ")+pct(1-p.minority):"")+
    '<br><b>'+money(r.power)+' ÷ '+money(r.cap)+' = '+pct(powerCoverage(r))+'</b> · '+lang("相对市值差额 ","Gap ")+pct(powerGap(r))+'</p>'+
    '<p>'+lang("假定维持性开支等于折旧摊销，营运资金不变。覆盖率表示情景股权价值占市值的比例，不能据此预测跌幅。两项现金收益率也不代表股东到手回报。",
    "Maintenance equals D&A and working capital is flat. Coverage is scenario equity divided by market cap. It does not predict downside. FCF yields do not measure cash payouts.")+'</p>'+
    '<div class="usTrial"><div class="spread"><b>'+lang("调整假设 · 仅本页试算","Try other assumptions")+'</b><button id="usReset" class="outline">'+lang("恢复","Reset")+'</button></div>'+
    '<label>'+lang("经营利润率","EBIT margin")+'<select id="usMargin"><option value="history">'+lang("五年中位 ","5Y median ")+yieldText(p.margin)+'</option>'+
      (Number.isFinite(r.margin)?'<option value="current">'+lang("近十二个月 ","TTM ")+yieldText(r.margin)+'</option>':'')+'</select></label>'+
    '<label>WACC <input id="usRate" type="range" min="2" max="25" step="0.1" value="'+fmt(r.wacc*100,1)+'"><output id="usRateValue"></output></label>'+
    '<label>'+lang("市值变动","Cap change")+'<input id="usMove" type="range" min="-75" max="75" value="0"><output id="usMoveValue"></output></label>'+
    '<div id="usResult" aria-live="polite"></div></div></details></section>';
}
function bindUSTrial(r){
  if(!$("usMath"))return;
  const rate=$("usRate"),move=$("usMove"),margin=$("usMargin");
  const update=()=>{
    const cap=r.cap*(1+move.valueAsNumber/100),w=rate.valueAsNumber/100;
    const result=usScenario(r,margin.value==="current"?r.margin:r.powerInputs.margin,w,cap);
    $("usRateValue").textContent=pct(w);
    $("usMoveValue").textContent=move.value+"%";
    $("usResult").innerHTML=metrics([[lang("滚动收益率","TTM yield"),yieldText(result.ttm)],
      [lang("三年中位收益率","3Y yield"),yieldText(result.median)],[lang("零增长股权价值","Flat-sales equity"),money(result.equity)],
      [lang("零增长覆盖率","Coverage"),pct(result.coverage)]]);
  };
  rate.oninput=move.oninput=margin.onchange=update;
  $("usReset").onclick=()=>{margin.value="history";rate.value=rate.defaultValue;move.value=0;update();};
  update();
}
function usCashDetail(r){
  return '<h3>'+lang("当前价格需要多少现金流？","How much cash does this price require?")+'</h3>'+
    metrics([["双期现金收益率",yieldText(lowerYield(r))],["正自由现金流年数",r.positive==null?"—":r.positive+" / 5"],
      [yieldText(hurdle)+lang(" 所需年现金流"," annual FCF needed"),money(r.cap>0?r.cap*hurdle:null)],
      [lang("零增长股权对照","Flat-sales equity"),money(r.power)]])+
    '<p class="copy">'+lang("所需年现金流等于市值乘所选收益率。零增长对照另用当前收入、五年经营利润率中位数和基准 WACC，假设维护开支等于折旧摊销，营运资金不变，沿用原模型权益调整。详见「估值检验」。",
      "Required FCF is market cap times the selected yield. Flat-sales equity uses current sales, five-year median EBIT margin, base WACC and equity bridge, maintenance equal to D&A and fixed working capital. See Valuation.")+'</p>'+
    (lowerYield(r)!=null&&lowerYield(r)<=0?'<p class="caution">'+lang("至少一期现金流非正，不能据此给出正的永续分配价值。","Nonpositive cash flow in at least one window precludes a positive payout perpetuity.")+'</p>':"")+
    metrics([[lang("现金及等价物","Cash & equivalents"),money(r.cce)],[lang("模型估算债务","Model debt"),money(r.screenDebt)],
      [lang("扣债后现金","Cash less debt"),money(r.netCash)],[lang("债务 / 经营现金流","Debt / CFO"),r.cfo>0&&Number.isFinite(r.screenDebt)?fmt(r.screenDebt/r.cfo)+"×":"—"]])+
    '<p class="copy">'+lang("扣债后现金仅看现金及等价物，未加有价证券。核实股份支付、净回购与稀释、租赁偿付、扩产投入后，再判断股东能拿到多少现金。","Cash less debt excludes marketable securities. Check stock compensation, net repurchases, dilution, leases and expansion capex before estimating shareholder cash.")+'</p>'+margins(r);
}
function cashTab(r){
  const us=r.usd, cash=r.cce, net=netAmount(r), o=r.owners;
  const annual=r.history.find(h=>h[0]==="2025-12-31");
  const lease=r.code==="601156" && annual && annual[5]?.[0]==="2026-03-28" && Math.abs(annual[3]-44.4348)<.01;
  $("body").innerHTML='<h3>'+lang("经营现金流减现金资本开支","Operating cash flow less cash capex")+' · '+unit(r)+'</h3>'+
    metrics([["经营现金流",money(r.cfo)],["现金资本开支",money(r.capex)],[lang("TTM 自由现金流","TTM FCF"),money(r.fcf)],[lang("近三财年中位数","3Y median"),money(r.medianFCF)]])+
    '<p class="copy">'+lang("合并现金流只是初筛值。需调整租赁偿付、受限资金、少数股东权益、异常回款与维持性支出，才能估算普通股可取得的现金。","Consolidated cash is a proxy. Check leases, restrictions, minority interests, collections and maintenance before estimating cash for common equity.")+'</p>'+
    (us?usCashDetail(r):
    metrics([[lang("TTM 收益率","TTM yield"),pct(r.cashYield)],[lang("三年中位收益率","Median / cap"),pct(r.medianYield)],["双期现金收益率",pct(lowerYield(r))],["税前股息率",pct(o?.divYield)]])+
    (lease?'<div class="guide"><h3>'+lang("租赁会改变可用现金","Lease payments change available cash")+'</h3>'+lang("2025 年合并自由现金流 44.43 亿元，扣除筹资活动列示的租赁付款 25.17 亿元后余 19.26 亿元。仅作年报压力测试，DCF 已处理的项目不重复扣除。","FY2025 consolidated FCF of CNY 4.443bn falls to 1.926bn after 2.517bn of lease payments in financing. A historical stress test only. Avoid a second deduction in DCF.")+' '+link(["2026-03-28 · pp. 103–104, 199","https://pdf.dfcfw.com/pdf/H2_AN202603271820806149_1.pdf#page=199"])+'</div>':'')+
    '<h3>'+lang("账面现金能覆盖多少债务？","Can cash cover estimated debt?")+'</h3>'+
    metrics([[lang("现金及等价物","Cash & equivalents"),money(cash)],[lang("货币资金","Book cash"),money(r.cash)],
      [lang("估算债务","Est. debt"),money(r.screenDebt)],[useBook?lang("货币资金净额","Book less debt"):lang("等价物口径净额","Cash less debt"),money(net)]])+
    '<p class="copy">'+lang("两种口径扣债后分别为 ","Net of debt, cash equivalents and book cash are ")+money(r.netCash)+" / "+money(r.bookNet)+" "+unit(r)+lang("。",". ")+
    (r.netCash!=null&&r.bookNet!=null&&(r.netCash>0)!==(r.bookNet>0)?'<b class="caution">'+lang("口径切换会改变结论。","The choice changes the result. ")+'</b>':"")+
    lang("估算含借款、债券、租赁及一年内到期非流动负债。另核查受限存款、子公司调拨限制与备用金。","Debt includes loans, bonds, leases and current maturities. Check restrictions, transfers and reserves.")+'</p>'+margins(r))+
    '<p class="bottom">'+lang("合并现金流量表、资产负债表及补充资料 · 本期 ","Consolidated cash flows, balance sheet & notes · Current ")+link(r.source)+
    (r.cashSources||[]).filter(Boolean).map(f=>" · "+lang("上年同期 ","Prior-year period ")+link(f)).join("")+
    r.history.slice(0,us?5:3).map(h=>" · "+esc(h[0])+" "+link(h[5])).join("")+'</p>';
}
function eventNotice(date,id){
  return id?link([date,"https://pdf.dfcfw.com/pdf/H2_"+id+"_1.pdf"]):esc(date)+" · "+lang("原文待核","unverified");
}
function ownerTab(r){
  const o=r.owners;
  if(!o&&!r.usd){$("body").textContent=lang("本快照尚未采集股东事件。","No shareholder event archive for this snapshot.");return;}
  if(!o){$("body").innerHTML='<p class="guide">'+lang("当前事件库仅覆盖 A 股。该市场的分配与股本变化待专项核实。","The event data covers A-shares only. Verify other markets separately.")+'</p>';return;}
  const reasons={buyback:["回购相关","Buyback"],convert:["债转股","Conversion"],option:["行权","Options"],awards:["限制性股票","Awards"],split:["送转","Stock dividend"],issue:["增发","Issuance"],ipo:["首发","IPO"],placing:["配售","Placing"],merger:["吸收合并","Merger"],other:["其他","Other"]};
  const empty='<p class="copy">'+lang("未匹配到可用记录，待核实。","No matching event. Verification pending.")+'</p>';
  const shares=n=>fmt(n,0);
  const confirmed=r.code==="601156"&&o.dividends.some(d=>d[2]==="2026-07-16" && Math.abs(d[3]-.677)<1e-6);
  $("body").innerHTML='<h3>'+lang("股东每股拿到了多少？","How much cash per share?")+'</h3>'+
    metrics([[lang("A 股收盘价（元）","Close (CNY)"),fmt(o.close)],[lang("近 12 月派息（元/股）","12M DPS (CNY)"),fmt(o.dps,4)],["税前股息率",pct(o.divYield)],[lang("近 12 月股本净变化","12M share change"),pct(o.shareChange)]])+
    '<p class="copy">'+lang("按除权除息日累计实施分配，尚未逐笔核对到账。遇送转、同日多笔或口径不清暂停计算。股本仅在变动记录连续时估算，空白项不能推断为零。","Implemented distributions by ex-date. Payment dates require separate checks. Stock dividends, overlapping ex-dates and uncertain coverage suspend yields. Share changes require continuous balances. Missing values are unknown.")+'</p>'+
    (confirmed?'<p class="guide">'+lang("2025 年度权益分派已核对实施公告，2026-07-16 为现金红利发放日，每股税前 0.677 元。","FY2025 distribution notice specifies July 16, 2026 as the payment date, gross CNY 0.677 per share. ")+link(["2026-07-08 · p. 1","https://static.cninfo.com.cn/finalpage/2026-07-08/1225413408.PDF#page=1"])+'</p>':'')+
    '<h3>'+lang("近五年实施分配","Five years of distributions")+'</h3>'+
    (o.dividends.length?table([lang("报告期","Period"),lang("除权除息日","Ex-date"),lang("税前元/股","CNY/share"),lang("每十股送转","Bonus per 10"),lang("公告日","Notice")],
      o.dividends.map(([p,n,x,d,b,id])=>[esc(p),esc(x),fmt(d,5),fmt(b),eventNotice(n,id)])):empty)+
    '<h3>'+lang("近 12 个月披露的回购进度","Buyback updates in the last 12 months")+'</h3>'+
    (o.repurchases.length?table([lang("公告日","Notice"),lang("起始日","Start"),lang("累计金额 · 亿元","Cumulative · CNY bn"),lang("累计股数","Shares"),lang("状态","Status")],
      o.repurchases.map(([n,start,a,q,done,id])=>[eventNotice(n,id),esc(start||"—"),money(a/1e8),shares(q),done?lang("已完成","Finished"):lang("进度待核","Check progress")])):empty)+
    '<p class="copy">'+lang("每项计划取最新累计值，可能跨年。回购股份可用于激励，实际减股看下表。回购金额不并入股息率。","Latest cumulative value per plan, possibly across years. Repurchases may fund incentives. Check reductions below. Buybacks are excluded from yield.")+'</p>'+
    '<h3>'+lang("近 12 个月股本变动","Share count changes over 12 months")+'</h3>'+
    (o.changes.length?table([lang("变动日","Effective"),lang("事由","Reason"),lang("增减股数","Change"),lang("总股数","Total"),lang("公告日","Notice")],
      o.changes.map(([x,n,q,total,reason,id])=>[esc(x),reason.split("+").map(k=>lang(...(reasons[k]||reasons.other))).join(" · "),shares(q),shares(total),eventNotice(n,id)])):empty)+
    '<p class="copy">'+lang("变动事由来自公告索引。混合变动需核对注销、股权激励及转股各自数量。数据来源为","Check actual cancellations, awards and conversions against each notice. Sources include ")+
    '<a target="_blank" rel="noopener" href="https://data.eastmoney.com/yjfp/">'+lang("东方财富分红送转","Eastmoney distributions")+'</a> · <a target="_blank" rel="noopener" href="https://data.eastmoney.com/gphg/">'+lang("股份回购","Buybacks")+'</a> · '+lang("股本变动及公司公告。","share capital changes and issuer notices.")+'</p>';
}
// Year 1 distributable cash C, annual per-share factor f. Exit at C * f^N / exit yield.
function holderIRR(cap,cash,payout,growth,dilution,exitYield,n){
  return Research.irr(cap,cash,payout,growth,dilution,exitYield,n);
}
const assumptions=new Map();
function valuationExtras(r){
  if(r.modelDate!==r.date || r.method!=="dcf" || r.funding || !(r.cap>0))return;
  if(r.power!=null)$("body").insertAdjacentHTML("afterbegin",margins(r));
  if(!(r.usd?usCoverage(r):r.cashEligible) || !(lowerYield(r)>0))return;
  const factor=en?10:1;
  const inputs=assumptions.get(r.code)||[Math.min(r.fcf,r.medianFCF),10,0,0,50,10];
  const fields=[
    [lang("首年可分配现金 · ","Year 1 cash · ")+unit(r),.000001,1e8],
    [lang("股权要求回报 %","Required return %"),.1,100],
    [lang("总现金年增长 %","Cash growth %"),-50,50],
    [lang("股数年变化 %","Share growth %"),-30,50],
    [lang("现金分红比例 %","Payout %"),0,100],
    [lang("退出现金收益率 %","Exit yield %"),.1,100]
  ];
  $("body").insertAdjacentHTML("beforeend",'<section id="lab"><h3>'+lang("股东现金情景 · 零增长与持有回报","Equity cash · no growth & holding returns")+'</h3>'+
    '<p>'+lang("默认把双期较低值暂作首年普通股可分配现金，尚未核实。请先扣除租赁、少数股东等调整。所有输入仅作用于本页试算。","The lower FCF is a placeholder for year-one common equity cash. Adjust for leases and minority claims first. These inputs affect only this simulation.")+'</p>'+
    '<div class="assumptions">'+fields.map(([label,min,max],i)=>'<label>'+label+'<input type="number" step="any" min="'+min+'" max="'+max+'" value="'+(i?inputs[i]:+(inputs[i]/factor).toFixed(6))+'"></label>').join("")+'</div>'+
    '<div id="results" aria-live="polite"></div><details><summary>'+lang("计算口径与限制","Formula & limitations")+'</summary><p>'+
    lang("零增长股权价值＝首年可分配现金 ÷ 要求回报率。隐含永续增长假定全部分配，等于要求回报率减首年现金收益率。两者均未另加净现金。持有 IRR 以可比总市值为成本，每年按现金分红比例派现，每股现金按（1＋现金增长）÷（1＋股数变化）递增。退出按下一年每股现金除以退出收益率。回购只影响股数，须另核对资金来源和再投资预算。未计税费。",
    "No-growth value is first-year equity cash divided by required return. Full payout implies growth of required return less the cash yield. Neither adds net cash. IRR uses current cap, yearly payouts and a per-share factor of (1 + growth) / (1 + share growth). Exit price uses next-year cash divided by exit yield. Buybacks enter through share count only. Check funding and reinvestment separately. Taxes and costs excluded.")+
    '</p></details><button id="restore" class="outline">'+lang("恢复示例假设","Restore example")+'</button></section>');
  const fieldsDOM=[...$("lab").querySelectorAll("input")];
  const update=()=>{
    if(fieldsDOM.some(el=>!el.value||!el.validity.valid)){
      $("results").textContent=lang("请填写范围内的有效数值。","Enter valid values within range.");return;
    }
    const values=fieldsDOM.map(el=>el.valueAsNumber);
    values[0]*=factor;
    assumptions.set(r.code,values);
    const [cash,rate,growth,dilution,payout,exit]=values.map((v,i)=>i?v/100:v);
    $("results").innerHTML=metrics([[lang("零增长股权价值","No-growth equity"),money(cash/rate)],
      [lang("相对市值","Gap"),pct(cash/rate/r.cap-1)],[lang("首年收益率","First-year yield"),pct(cash/r.cap)],
      [lang("隐含永续增长","Implied growth"),rate-cash/r.cap<=-1?"—":pct(rate-cash/r.cap)]])+
      table([lang("持有期","Years"),lang("年化 IRR","Annual IRR"),lang("较要求回报","vs. required")],
        [3,5,10].map(n=>{const irr=holderIRR(r.cap,cash,payout,growth,dilution,exit,n);return [n+lang(" 年","Y"),pct(irr),irr==null?"—":points(irr-rate)];}));
  };
  $("lab").oninput=update;$("restore").onclick=()=>{assumptions.delete(r.code);detail();};update();
}
function reviewGuide(){
  const checks=snapshot.checks||[];
  const errors=key=>checks.map(d=>{const x=d.summary[key];return [d.origin+" → "+(d.origin+1),d.n,pct(x.median_absolute),pct(x.high/d.n),pct(x.low/d.n)];});
  return '<h3>'+lang("低预期与真实现金流","Cash & low expectations")+'</h3>'+
    '<p><a target="_blank" rel="noopener" href="https://mp.weixin.qq.com/s/KMJZGK3DKYlSzs6lsWLcDw">'+lang("静瑞资本原文 ↗","Original essay ↗")+'</a> · '+
    lang("阈值由本项目试设。质量通过后，限同日批量 DCF 且披露通过校验的 A 股。先看 TTM，再要求近三财年自由现金流中位数除以当前市值也达到门槛，再要求所选现金扣估算债务为正。最后检查价格要求的 EBIT 利润率不超过五年中位数。","Thresholds are experimental. After quality, require verified A-share inputs with same-day screening DCF, then TTM and three-year median FCF yields at or above the floor, cash above debt and required EBIT margin no higher than the five-year median.")+'</p>'+
    '<p>'+lang("高分红组要求通过质量和同日披露检验，双期现金为正且近 12 月税前股息率至少 3%。零增长组要求净现金组内零增长价值高于市值且零增长所需利润率过关。陷阱待查指 TTM 达标，但三年中位未过、估算净额非正，或股息率高于双期较低的正收益率。缺失不能当作反证。","Dividend group requires quality and same-day validation, positive FCF on both measures and gross yield ≥3%. Flat-sales upside requires the cash and debt tests, zero-growth value above market cap and a passing flat margin. Risk flags indicate a failed median or debt test, or dividends above the lower positive cash yield after a TTM pass.")+'</p>'+
    '<h3>'+lang("美股 · 低预期与真实现金流","US · Cash & low expectations")+'</h3>'+
    '<p>'+lang("分市场独立筛选。美股要求同日模型和市值、五个连续财年有披露，经营利润率均正，至少四年自由现金流为正。滚动自由现金流和经营现金流为正，利润率至少为五年中位数的一半，债务不超过经营现金流三倍。此项只检验持续性，ROIC 和股东实际分配另核。随后检查两期收益率、现金及等价物扣债、所需利润率。零增长覆盖市值与负现金流组独立查看。","US continuity requires matching prices and models, five positive annual EBIT margins, at least four positive FCF years, positive trailing FCF and CFO, a margin at least half the five-year median and debt no greater than 3× CFO. Review ROIC and payouts separately. Then test both yields, cash equivalents less debt and the required margin. Flat-sales coverage and negative cash flow are independent groups.")+'</p>'+
    '<h3>'+lang("A 股 · 用下一年现金流回看估计误差","A-shares · Checking estimates against next-year cash")+'</h3>'+
    '<p>'+lang("当前样本中剔除金融和地产，要求起点两种现金为正、收入为正及披露齐备。用三季度末滚动值预测下一年同期。误差＝（估计－实际）÷ 起点收入。历史按现有档案重建，有幸存和重述偏差，不能推断选股回报。","Current universe excluding finance and property, positive starting cash on both measures and sales, with complete filings. Q3 trailing estimates compared with the next Q3. Error is estimate less actual, divided by starting revenue. Current archives have survival and revision bias. This does not measure investment returns.")+'</p>'+
    [["ttm","TTM","TTM"],["median3","三财年中位数","3Y median"],["lower","两者较低值","Lower of both"]].map(([k,z,e])=>'<h3>'+lang(z,e)+'</h3>'+table([lang("区间","Period"),lang("样本","Count"),lang("绝对误差中位","Median |error|"),lang("高估 >5%","Over >5%"),lang("低估 >5%","Under >5%")],errors(k))).join("");
}
function marketBasis(r){
  let basis=lang("交易所行情源总市值。","Provider-reported cap.");
  if(r.code==="TSM"){
    basis=lang("按每份 ADS 代表五股普通股折算集团市值。","Group cap uses five ordinary shares per ADS. ");
    if(r.twdPerUSD)basis+=link([r.fxDate,"https://www.cbc.gov.tw/en/lp-700-2.html"])+" · "+fmt(r.twdPerUSD,3)+" TWD/USD";
  }else if(r.code==="GOOGL"){
    basis=lang("A、C 类各按本类收盘价，B 类按 A 类估算。","A and C at own closes. Class B at A close. ");
  }else if(r.capEstimate){
    basis=r.code==="META"?lang("估算市值按 A 类收盘价乘 SEC 封面 A、B 股数之和。","Estimated cap uses Class A close × SEC cover shares of A and B. "):
      lang("收盘价与披露股数估算市值。","Cap estimated from close and disclosed shares. ");
  }
  return '<p class="copy">'+lang("收盘价 ","Close ")+"US$"+fmt(r.closeUSD)+
    (r.quoteSource?" · "+esc(r.quoteSource):"")+" · "+basis+
    (r.sharesDate?lang(" 股数日期 "," Share count as of ")+esc(r.sharesDate):"")+'</p>';
}
function compareCash(){
  const title=t(active)+" · "+matches.length;
  const header=[lang("公司","Company"),lang("TTM 收益率","TTM yield"),lang("三年中位 / 市值","3Y / cap"),"税前股息率",
    lang("等价物净额","Net CCE"),lang("货币资金净额","Net book cash"),lang("基准所需","Base required"),lang("零增长所需","Flat required"),
    lang("五年中位利润率","5Y margin"),lang("优先复核","Check first")];
  const issues=r=>{
    if(!r.cashEligible)return lang("资格与披露","Eligibility");
    if(lowerYield(r)==null)return lang("数据待核","Data gaps");
    if(r.netCash!=null&&r.bookNet!=null&&(r.netCash>0)!==(r.bookNet>0))return lang("净额口径翻转","Cash definition");
    if(cashTTM(r)&&!cashBoth(r))return lang("近期现金抬升","Recent uplift");
    if(!cashTTM(r))return lang("TTM 未过","TTM fail");
    if(!cashPositive(r))return lang("偿债能力","Debt cover");
    if(r.owners?.divYield>lowerYield(r))return lang("分红覆盖","Payout cover");
    if(fitsHistory(r,r.cashImplied)&&r.flatMargin!=null&&!fitsHistory(r,r.flatMargin))return lang("依赖收入增长","Needs growth");
    return cashPass(r)?lang("现金归属","Ownership"):lang("利润率假设","Margin assumptions");
  };
  const button=(r,i)=>'<button data-index="'+i+'">'+esc(r.name)+' · '+esc(r.code)+'</button>';
  const domesticTable=()=>table(header,matches.map((r,i)=>[button(r,i),pct(r.cashYield),pct(r.medianYield),
    pct(r.owners?.divYield),money(r.netCash),money(r.bookNet),pct(r.cashImplied),pct(r.flatMargin),pct(r.marginAnchor),issues(r)]));
  const usTable=()=>table([lang("公司","Company"),lang("TTM 收益率","TTM yield"),lang("三年中位 / 市值","3Y / cap"),
      lang("零增长覆盖率","Flat-sales coverage"),"双期现金收益率",
      lang("扣债后现金","Cash less debt"),lang("零增长对照","Flat-sales equity"),"相对市值",lang("基准所需","Base required"),
      lang("零增长所需","Flat required"),lang("五年中位利润率","5Y margin")],
    matches.map((r,i)=>[button(r,i),yieldText(r.cashYield),yieldText(r.medianYield),pct(powerCoverage(r)),yieldText(lowerYield(r)),money(r.netCash),
      money(r.power),pct(powerGap(r)),pct(r.cashImplied),pct(r.flatMargin),pct(r.marginAnchor)]));
  $("sideBySide").innerHTML='<h2>'+title+'</h2><p class="copy">'+matches[0].date+' · '+unit(matches[0])+' · '+
    lang("利润率均为 EBIT 口径。点击公司查看证据。","EBIT margins. Select a company for evidence.")+'</p>'+(usCash?usTable():domesticTable());
  $("sideBySide").onclick=e=>{
    const b=e.target.closest("button[data-index]");if(!b)return;
    $("comparison").close();
    const target=$("list").querySelector('[data-i="'+b.dataset.index+'"]');
    tab=3;target.click();target.scrollIntoView({block:"nearest"});
    if(matchMedia("(max-width:760px)").matches)$("detail").scrollIntoView();
  };
  $("comparison").showModal();
}

"use strict";
const $ = id => document.getElementById(id);
const rows = snapshot.rows;
if(snapshot.expectedRows!=null && rows.length!==snapshot.expectedRows){
  document.querySelector("main").textContent="公司数据加载不完整，请刷新。 / Incomplete company data. Please reload.";
  throw Error("Incomplete public snapshot");
}
let en=false;
const t = label => en && Object.prototype.hasOwnProperty.call(english,label) ? english[label] : label;
const lang = (zh,eng)=>en?eng:zh;
const money = v => en && Number.isFinite(v) ? fmt(v/10,3) : fmt(v);
const unit = r => r.usd?lang("亿美元","USD bn"):lang("亿元","CNY bn");
const amount = (v,r) => en ? (r.usd?"$":"¥")+money(v)+"B" : money(v)+" "+unit(r);
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => "&#" + ch.charCodeAt(0) + ";");
const fmt = (n, digits=2) => Number.isFinite(n) ? n.toLocaleString(lang("zh-CN","en-US"), {minimumFractionDigits:digits,maximumFractionDigits:digits}) : "—";
const pct = n => Number.isFinite(n) ? fmt(n*100,1)+"%" : "—";
const points = n => Number.isFinite(n) ? fmt(n*100,1)+lang(" 个百分点"," pp") : "—";
const link = f => f && f[1].startsWith("https://") ? '<a target="_blank" rel="noopener" href="'+esc(f[1])+'">'+esc(f[0])+' ↗</a>' :t("待核实");
const metrics = data => '<div class="numbers">'+data.map(([key,v])=>'<div><small>'+t(key)+'</small><strong>'+v+'</strong></div>').join("")+'</div>';
const table = (head,body) => '<div class="grid"><table><thead><tr>'+head.map(h=>'<th>'+t(h)+'</th>').join("")+'</tr></thead><tbody>'+body.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const rank = ["价格复核","质量与回撤","质量观察","轻资产观察","先查风险","专项研究","继续观察"];
const groups = {
  "全部":()=>true, "质量与回撤":r=>r.quality && r.pullback, "经营承压":r=>r.quality && r.trough,
  "双重承压":r=>r.quality && r.pullback && r.trough, "质量初筛":r=>r.quality,
  "低于基准":r=>r.quality && r.cap>0 && r.values[1]>r.cap, "价格复核":r=>r.below, "轻资产观察":r=>r.group==="轻资产观察",
  "先查风险":r=>r.group==="先查风险", "专项研究":r=>r.group==="专项研究"
};
const methods = {
  "常规经营":["主营利润与现金流互证。用零增长情景检查价格中包含多少扩张预期。","若连续两期回款慢于收入，或维持性投入持续增加，重新评估现金创造能力。"],
  "新上市":["从招股书追溯经营历史，用上市后股本、受限资金和净募资重建股权价值。","若募资已被项目承诺锁定，或后续发行摊薄每股价值，重算现金与股数。"],
  "周期经营":["对照跨周期利润率与当前利润率，用产能利用率、售价和库存验证供需。五年中位数可能只覆盖半轮周期。","若同行恢复而本企业继续丢失份额，或新增产能回报低于资金成本，放弃简单均值回归。"],
  "科技成长":["核实复购、研发费用化和客户集中度，用反向 DCF 检查市场所要求的利润率。","若增长依赖持续补贴、频繁增发或研发资本化，核查每股现金流与客户留存。"],
  "转盈与融资":["先评估不融资时的现金跑道，再测试转盈时间、融资缺口与失败情景。","若资金先于盈利拐点耗尽，需按新融资条款重算稀释。"],
  "地产项目":["按项目核实可回收资产，扣税费、交付成本、优先债务与担保。","受限资金不能调拨或项目延期时，重新评估偿付能力。"],
  "金融分部":["核实普通股资本、信用损失和分红约束，采用剩余收益法或分部估值。","若拨备不足或需要补充资本，重新估算普通股净资产和可持续 ROE。"],
  "研发管线":["按管线和授权权益分拆风险调整净现值，已承诺的研发支出单独计算。","若节点延期、授权条件变化或融资早于里程碑，重估概率和稀释。"],
  "美股专用":["使用美元专用情景，复核股份支付、数据中心投入和稀释后每股现金。","若新增资本投入不能改善长期自由现金流，下调稳定回报假设。"]
};
const sortZh={
  cash:["双期现金收益率，从高到低","取 TTM 和近三财年自由现金流中位数两者较低值，除以当日可比总市值。缺少任一项的排在最后。"],
  dividend:["税前股息率，从高到低","最近十二个月按除权除息日累计税前每股现金，除以 A 股收盘价。送转、股本不可比或数据缺失的排在最后。"],
  value:["先看质量，再按偏弱估值差排序","质量过关且通过三项价格检验的优先，其次看其他质量过关的公司。层内按偏弱估值 ÷ 市值 − 1 降序，再看 ROIC。缺少同日估值的随后列出。其余按复核分组和代码排列。"],
  review:["分组优先，同组按代码升序","顺序为"+rank.join(" → ")+"。同组内的先后与折价、回撤大小无关。"],
  base:["基准估值相对市值，从高到低","基准估值 ÷ 可比市值 − 1。正值表示估值高于市值。仅比较同日估值，缺失或不可比的排在最后。"],
  weak:["偏弱估值相对市值，从高到低","偏弱估值 ÷ 可比市值 − 1。仅比较同日估值，缺失或不可比的排在最后。"],
  cap:["人民币在前，美元在后","同一币种内按可比市值降序，未核实的排在最后。"],
  drawdown:["三年市值回撤，从大到小","以周度市值高点为参照。回撤越深，排名越靠前。"],
  median_roic:["五年 ROIC 中位数，从高到低","使用至少四个有效年度的经营资本回报率。"],
  code:["证券代码升序","按证券代码或美股代码排列。"]
};
function englishSortHelp(){return {
  cash:["Lower cash yield first, descending","The lower of TTM and three-year median FCF divided by market cap. Missing inputs come last."],
  dividend:["Gross dividend yield, descending","Cash per share over the last 12 months by ex-date divided by the A-share close. Non-comparable or missing data comes last."],
  value:["Quality first, then bear-case gap","Quality companies passing all three price tests come first. Within each tier, rank by bear-case value divided by market cap minus one, then by ROIC. Missing same-day estimates follow. Other companies appear by group and ticker."],
  review:["Group first, then ticker","Order by "+rank.map(k=>english[k]).join(" → ")+". Discounts and drawdowns do not affect the order within groups."],
  base:["Base-case gap, highest first","Base value divided by market cap minus one. Positive means the estimate exceeds market cap. Missing or mismatched dates come last."],
  weak:["Bear-case gap, highest first","Bear-case value divided by market cap minus one. Missing or mismatched dates come last."],
  cap:["CNY first, then USD","Rank by market cap within each currency. Unverified figures come last."],
  drawdown:["Deepest drawdown first","Measured from the peak weekly market cap over three years."],
  median_roic:["Highest median ROIC first","Median operating ROIC over the last five fiscal years, with at least four usable observations."],
  code:["Ticker, ascending","Sorted by security code or US ticker."]
};}
let sortHelp=sortZh;
const relative=(r,i)=>r.cap>0 && r.modelDate===r.date && Number.isFinite(r.values[i])?r.values[i]/r.cap-1:null;
const comparison=(r,sort)=>relative(r,sort==="weak"||sort==="value"?0:1);
const descending=(a,b)=>(b??-Infinity)-(a??-Infinity);
function priceValues(r){
  if(!r.quality || relative(r,0)==null || !Number.isFinite(r.cap) ||
     !Number.isFinite(r.power) || !Number.isFinite(r.stress))return null;
  return [r.values[0],r.power,r.stress];
}
function priceChecks(r){
  const values=priceValues(r);
  return values ? values.filter(v=>v>r.cap).length : null;
}
// Keep the original quote, group membership and ranking independent of the simulation.
function priceScale(r){
  const values=priceValues(r);
  if(!values)return null;
  const close=r.closeCNY??r.owners?.close;
  const perShare=!r.usd && Number.isFinite(close) && close>0;
  const start=perShare?close:r.cap;
  const levels=values.map(v=>v/r.cap*start);
  const max=Math.ceil(Math.max(1.5*start,1.08*Math.max(...levels))*100)/100;
  return {values,perShare,start,levels,max};
}
function simulatePrice(r,scale,quote){
  if(!scale||!Number.isFinite(quote)||quote<=0)return null;
  const cap=quote===scale.start?r.cap:r.cap*(quote/scale.start);
  const tests=scale.values.map(value=>({pass:value>cap,gap:value/cap-1}));
  return {cap,tests,passed:tests.filter(test=>test.pass).length};
}
function tier(r){
  if(!r.quality)return 3;
  if(relative(r,0)==null)return 2;
  return r.below && priceChecks(r)===3?0:1;
}
function compareRows(a,b,sort){
  const code=a.code.localeCompare(b.code);
  const review=rank.indexOf(a.group)-rank.indexOf(b.group)||code;
  const roic=descending(a.median_roic,b.median_roic)||code;
  if(sort==="value"){
    const first=tier(a),second=tier(b);
    if(first!==second)return first-second;
    if(first===3)return review;
    return descending(relative(a,0),relative(b,0))||roic;
  }
  if(sort==="cash")return descending(lowerYield(a),lowerYield(b))||roic;
  if(sort==="dividend")return descending(a.owners?.divYield,b.owners?.divYield)||code;
  if(sort==="review")return review;
  if(sort==="base"||sort==="weak")return descending(comparison(a,sort),comparison(b,sort))||roic;
  if(sort==="cap")return Number(a.usd)-Number(b.usd)||descending(a.cap,b.cap)||code;
  if(sort==="drawdown")return (a.drawdown??1)-(b.drawdown??1)||code;
  if(sort==="median_roic")return roic;
  return code;
}
const capText=r=>r.cap!=null?amount(r.cap,r):r.screenCap!=null?lang("参考 ","Est. ")+amount(r.screenCap,r):t("市值待核");
let active="全部", selected, tab=0, series="市值", matches=[];
const storageKey="investing-dashboard.language";
const staticText=[...document.querySelectorAll("title,.brand span,#rules,#portfolioButton,.intro h1,.intro small,#presets>*,.sr,#sort option,#reset,footer,#guide button,#closeCompare,#guide h2,#guide h3,#guide p:not(:last-of-type),#guide a,#guide span")].map(el=>[el,el.textContent]);
const labels=[...document.querySelectorAll("[aria-label]")].map(el=>[el,el.getAttribute("aria-label")]);
function options(id,title,items) {
  const select=$(id), old=select.value;
  const choices=[...new Set(items)].sort((a,b)=>t(a).localeCompare(t(b),lang("zh","en")));
  select.replaceChildren(new Option(t(title),""), ...choices.map(s=>new Option(t(s),s)));
  select.value=old;
}
function setLanguage(locale){
  const discount=$("discount")?.value, expanded=$("detail").querySelector("details")?.open;
  const scroll=$("list").scrollTop;
  en=locale==="en";
  document.documentElement.lang=lang("zh-CN","en");
  sortHelp=en?englishSortHelp():sortZh;
  for(const button of $("language").querySelectorAll("button"))button.setAttribute("aria-pressed",button.dataset.lang===document.documentElement.lang);
  for(const [el,zh] of staticText)el.textContent=t(zh);
  for(const [el,zh] of labels)el.setAttribute("aria-label",t(zh));
  $("query").placeholder=t("搜索公司或代码");
  $("stamp").textContent=lang("A 股 · ","A-shares · ")+snapshot.date;
  const count=fmt(rows.filter(r=>!r.usd&&!r.hk).length,0), us=rows.filter(r=>r.usd);
  $("universe").textContent=count+lang(" 家 A 股 · 筛选市值超 "+fmt(snapshot.threshold,0)+" 亿元　/　"," A-shares · Market cap above CNY "+fmt(snapshot.threshold/10,1)+" bn　/　")+us.length+lang(" 家美股 · "," US stocks · ")+(us[0]?.date||"—");
  if(snapshot.hkDate)$("universe").textContent+="　/　"+hkRows.length+lang(" 家港股主板 · "," HK Main Board · ")+snapshot.hkDate;
  options("board","全部板块",rows.map(r=>r.board));
  options("route","全部研究类型",rows.flatMap(r=>r.routes));
  options("industry","全部行业",rows.map(r=>r.industry));
  $("cashGuide").innerHTML=reviewGuide();
  $("rules").onclick=()=>{$("guide").showModal();$("guide").scrollTop=0;};
  render(false);
  $("list").scrollTop=scroll;
  if(expanded)$("detail").querySelector("details").open=true;
  if(discount!=null && $("discount")){$("discount").value=discount;$("discount").oninput();}
}
for(const button of $("language").querySelectorAll("button")){
  button.onclick=()=>{
    setLanguage(button.dataset.lang);
    try{localStorage.setItem(storageKey,document.documentElement.lang);}catch{} // Offline or disabled storage
  };
}
const usNames={
  NVDA:"英伟达 輝達 辉达 英偉達", AAPL:"苹果 蘋果", AMD:"超威半导体 超微半导体 超微半導體",
  AMZN:"亚马逊 亞馬遜", ARM:"安谋 安謀", GOOGL:"谷歌 Google GOOG", INTC:"英特尔 英特爾",
  META:"脸书 臉書 Facebook", MSFT:"微软 微軟", TSLA:"特斯拉", TSM:"台积电 台積電 臺積電 TSMC 2330"
};
const queryKey=s=>s.toLowerCase().replace(/\s+/g,"");
const hkRows=rows.filter(r=>r.hk);
const searchNames=new Map(rows.map(r=>[r,queryKey(r.code+"|"+r.name+"|"+(r.hk?
  [r.traditional,r.english,r.code+".HK","hk"+r.code,"hk"+Number(r.code)].join("|"):(usNames[r.code]||"").replaceAll(" ","|")))]));
const usRows=rows.filter(r=>r.usd);
function render(reset=true){
  const q=queryKey($("query").value);
  const filtered=rows.filter(r=>(view==="hk"?r.hk:!r.hk||["value","dcf"].includes(view)) &&
    (view!=="cash"||r.usd===usCash) && searchNames.get(r).includes(q) &&
    (!$("board").value || r.board===$("board").value) && (!$("route").value || r.routes.includes($("route").value)) &&
    (!$("industry").value || r.industry===$("industry").value));
  const available=renderViews();
  $("groups").replaceChildren(...Object.entries(available).map(([k,check])=>{
    const btn=document.createElement("button");
    btn.innerHTML=t(k)+"<b>"+filtered.filter(check).length+"</b>";
    btn.setAttribute("aria-pressed",active===k);
    btn.onclick=()=>{active=k;render();};
    return btn;
  }));
  const sort=$("sort").value;
  $("order").textContent=sortHelp[sort][0];
  $("sortHelp").textContent=sortHelp[sort][1];
  for(const button of $("presets").querySelectorAll("button")){
    button.setAttribute("aria-pressed",active===button.dataset.group && sort===button.dataset.sort);
  }
  matches=filtered.filter(available[active]).sort((a,b)=>compareRows(a,b,sort));
  if(reset || !matches.includes(selected)) selected=matches[0];
  if(view==="cash")$("compareCash").disabled=!matches.length;
  const label=({cash:"双期现金收益率",dividend:"税前股息率",value:"偏弱估值差",base:"基准估值差",weak:"偏弱估值差",median_roic:"五年 ROIC 中位数"})[sort]||"三年市值回撤";
  $("count").textContent=matches.length+lang(" 家 · "," results · ")+(view==="flat"?t(active):sort==="value"?matches.filter(r=>r.quality).length+lang(" 家通过初筛"," quality passes"):t(label));
  if(view==="hk")$("count").textContent=matches.length+lang(" 家 · "," results · ")+t(active);
  $("list").innerHTML=matches.map((r,i)=>{
    const metric=sort==="cash"?lowerYield(r):sort==="dividend"?r.owners?.divYield:sort==="median_roic"?r.median_roic:label==="三年市值回撤"?r.drawdown:comparison(r,sort);
    const showCash=(r.usd||r.hk)&&sort==="value"||r.hk&&sort==="cap";
    const metricLabel=showCash?lang("静瑞思路 · 双期现金收益率","Jingrui · Lower cash yield"):sort==="value" && !r.quality?"未过初筛或不适用":label;
    const indicator=showCash?yieldText(lowerYield(r)):sort==="value" && !r.quality?"—":sort==="cash"?yieldText(metric):pct(metric);
    return '<button data-i="'+i+'" aria-pressed="'+(r===selected)+'">'+
      '<div class="spread"><strong><span class="position">'+(i+1)+'</span>'+esc(r.name)+'</strong><span class="amount">'+capText(r)+'</span></div>'+
      '<div class="spread"><span>'+esc(r.code)+' · '+esc(t(r.board))+'</span><span>'+(r.hk?hkMethod(r):t(r.group))+'</span></div>'+
      (view==="flat"?'<div class="spread"><span>'+t(r.flat?(r.flat.equity?"股权试算":"仅经营价值"):r.illustration?"示例校准":r.pending)+'</span><b class="key">'+(r.flat?amount((r.flat.equity||r.flat.operating)[1],r):"")+'</b></div>':
      '<div class="spread"><span>'+t(metricLabel)+'</span><b class="key'+(metric<0 && indicator!=="—"?" negative":"")+'">'+indicator+'</b></div>')+
      (label!=="三年市值回撤" && r.drawdown!=null?'<div class="spread"><span>'+t("三年市值回撤")+'</span><span>'+pct(r.drawdown)+'</span></div>':'')+'</button>';
  }).join("") || '<p class="empty">'+lang("暂无符合条件的公司","No matches")+'</p>';
  if(!matches.length && q && hkRows.some(r=>searchNames.get(r).includes(q))){
    $("list").innerHTML='<p class="empty"><button id="openHKResult" class="outline">'+lang("查看港股 · 静瑞思路","Open HK cash valuation")+'</button></p>';
    $("openHKResult").onclick=()=>openHK(true);
  }
  if(!matches.length && q && usRows.some(r=>searchNames.get(r).includes(q))){
    $("list").innerHTML='<p class="empty">'+lang("当前分组未包含该美股。","This US stock is outside the current group.")+
      ' <button id="openUSResult" class="outline">'+lang("查看美股 · 静瑞思路","Show US cash valuation")+'</button></p>';
    $("openUSResult").onclick=()=>openUSCash(true);
  }
  $("list").scrollTop=0;
  detail();
}
$("list").onclick=e=>{
  const b=e.target.closest("button[data-i]"); if(!b)return;
  $("list").querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed","false");
  selected=matches[+b.dataset.i];b.setAttribute("aria-pressed","true");
  if(usCash||view==="hk"){
    const url=new URL(location.href);
    url.searchParams.set("code",selected.code);
    try{history.replaceState(null,"",url);}catch{} // Offline copies
  }
  detail();if(matchMedia("(max-width:760px)").matches)$("detail").scrollIntoView();
};
for(const button of $("presets").querySelectorAll("button")){
  button.onclick=()=>{setView("value");active=button.dataset.group;$("sort").value=button.dataset.sort;render();};
}
for(const id of ["board","route","industry","sort"]) $(id).onchange=()=>render();
$("query").oninput=()=>{
  const q=queryKey($("query").value);
  if(view==="cash"&&!usCash&&q&&usRows.some(r=>searchNames.get(r).includes(q))&&
      !rows.some(r=>!r.usd&&searchNames.get(r).includes(q)))return openUSCash(true);
  render();
};
$("reset").onclick=()=>{for(const k of ["board","route","industry","query"])$(k).value="";resetCash();priceTrial=null;setView("value");series="市值";render();};
let priceTrial=null;
function renderPricePanel(r){
  const panel=$("pricePanel"), scale=priceScale(r);
  if(priceTrial?.row!==r)priceTrial=null;
  if(!scale){panel.hidden=true;return;}
  if(!priceTrial)priceTrial={row:r,quote:scale.start,open:null};
  const {start,levels,perShare,max}=scale;
  const axis=v=>perShare?lang(fmt(v)+" 元","¥"+fmt(v)):amount(v,r);
  const titles=[lang("偏弱 DCF","Bear DCF"),lang("收入零增长","Flat sales"),
    Number.isFinite(r.wacc)?lang("折现率 ","WACC ")+pct(r.wacc)+" → "+pct(r.wacc+.01):lang("折现率上调 1 个百分点","WACC +1 pp")];
  const label=perShare?lang("假设股价","Share price"):lang("假设市值","Market cap");
  const current=perShare?lang("收盘价","Close"):lang("收盘市值","Closing cap");
  panel.open=priceTrial.open??(tab===0||tab===1);
  panel.innerHTML='<summary><b>'+lang("三项价格检验","Three price tests")+'</b><span id="priceScore" aria-live="polite"></span></summary>'+
    '<div class="trialBody"><div class="trialBar">'+
    (perShare?'<label for="trialInput">'+label+' <input id="trialInput" type="number" min="0.01" max="'+max+'" step="0.01" inputmode="decimal"> '+lang("元","CNY")+'</label>':
      '<label for="trialSlider">'+label+' <output id="trialQuote"></output></label>')+
    '<span id="trialCap"></span><button type="button" id="trialReset">'+lang("恢复","Restore ")+current+' '+axis(start)+'</button></div>'+
    '<input type="range" aria-label="'+label+'" id="trialSlider" min="'+(perShare ? 0.01 : 0.0001)+'" max="'+max+'" step="'+(perShare ? 0.01 : 0.0001)+'">'+
    '<div id="trialError" role="alert" hidden></div>'+
    '<div class="trialLegend"><span>'+lang("模型估值","Model value")+'</span><span>'+label+'</span><span>'+lang("估值相对市值","Gap to cap")+'</span></div>'+
    titles.map((name,i)=>'<div class="trialRow"><div class="trialName">'+name+
      '<small>'+amount(scale.values[i],r)+'</small></div><div class="trialPlot">'+
      (perShare?'<b>'+axis(levels[i])+'</b>':'')+
      '<div class="trialTrack" aria-hidden="true"><i style="width:'+Math.max(0,levels[i]/max*100)+'%"></i><span></span></div></div>'+
      '<div class="trialVerdict"><b></b><small></small></div></div>').join("")+
    '<div class="trialNote">'+lang("固定股本和估值假设，估值高于模拟市值才通过。试算不改变收盘排名。","Shares and valuations stay fixed. Value must exceed simulated cap. Rankings use closing prices.")+'</div></div>';
  const slider=$("trialSlider"), input=$("trialInput");
  const bars=[...panel.querySelectorAll(".trialRow")];
  const update=quote=>{
    const result=simulatePrice(r,scale,quote);
    if(!result)return;
    priceTrial.quote=quote;
    const simulated=quote!==start;
    $("priceScore").textContent=(simulated?lang("试算通过 ","Simulated passes "):lang("收盘通过 ","Passes at close "))+result.passed+" / 3";
    $("trialError").hidden=true;
    slider.value=quote;
    if(input){
      if(input.valueAsNumber!==quote)input.value=quote.toFixed(2);
    }else $("trialQuote").textContent=axis(quote);
    $("trialCap").textContent=perShare?lang("对应市值 ","Cap ")+amount(result.cap,r):"";
    $("trialReset").disabled=!simulated;
    slider.setAttribute("aria-valuetext",axis(quote));
    panel.style.setProperty("--trialPosition",100*quote/max+"%");
    bars.forEach((bar,i)=>{
      const {pass,gap}=result.tests[i];
      bar.dataset.pass=String(pass);
      bar.querySelector(".trialVerdict b").textContent=pass?lang("通过","Pass"):lang("未通过","Fail");
      bar.querySelector(".trialVerdict small").textContent=(gap>0?"+":"")+fmt(gap*100,Math.abs(gap)<.001?3:1)+"%";
    });
  };
  panel.ontoggle=()=>{if(panel.isConnected && priceTrial?.row===r)priceTrial.open=panel.open;};
  slider.oninput=()=>update(slider.valueAsNumber);
  if(input){
    input.oninput=()=>{
      if(input.validity.valid && Number.isFinite(input.valueAsNumber))return update(input.valueAsNumber);
      $("trialError").textContent=lang("请输入 0.01 至 "+fmt(max)+" 元之间的价格，最多两位小数。图中保留上次有效值。",
        "Enter 0.01 to "+fmt(max)+" CNY with up to two decimals. Last valid result shown.");
      $("trialError").hidden=false;
      $("trialReset").disabled=false;
    };
    input.onblur=()=>{if($("trialError").hidden)input.value=priceTrial.quote.toFixed(2);};
  }
  $("trialReset").onclick=()=>update(start);
  update(priceTrial.quote);
}
function evidence(r){
  const sort=$("sort").value, weak=relative(r,0), checks=priceChecks(r);
  if(en){
    const status=checks==null?"Price tests pending":checks+" / 3 price tests passed at close";
    const summary=r.quality?"Quality passed · "+status:"Quality screen failed or not applicable · "+t(r.group);
    const gap=weak==null?"No comparable same-day valuation.":"Bear case "+amount(r.values[0],r)+
      (weak===0?" equals market cap.":", "+pct(Math.abs(weak))+(weak<0?" below":" above")+" market cap.");
    const draw=r.drawdown!=null && r.drawdown>-1 && r.cap?
      '<p>Three-year weekly peak ≈ '+amount(r.cap/(1+r.drawdown),r)+'. Current cap '+amount(r.cap,r)+'. Drawdown '+pct(r.drawdown)+'. Monthly observations may miss the weekly peak.</p>':"";
    return '<div class="evidence"><details><summary>#'+(matches.indexOf(r)+1)+' · '+summary+'</summary><p>'+sortHelp[sort][1]+'</p>'+
      '<p>Quality considers five years of profits, free cash flow, capital returns and recent risks. Quality &amp; drawdown also requires a fall of at least 25% from the three-year weekly peak. A valuation gap compares estimated value with current market cap.</p>'+
      '<p>Each price test checks whether the bear case, zero-growth estimate or value at a discount rate 1 percentage point higher exceeds market cap.</p></details>'+
      (r.quality?'<p class="'+(weak<0?"caution":"")+'">'+gap+(checks!==3?" The full set of tests has not passed.":" Verify competitive advantages and margin of safety.")+'</p>':"")+draw+'</div>';
  }
  const status=checks==null?"三项价格检验待核":"收盘价格检验通过 "+checks+" / 3";
  const summary=r.quality?"质量初筛通过 · "+status:"质量初筛未通过或不适用 · "+r.group;
  const gap=weak==null?"缺少同日可比估值。":"偏弱估值 "+fmt(r.values[0])+" "+unit(r)+"，"+(weak===0?"与市值相同":(weak<0?"低于":"高于")+"市值 "+pct(Math.abs(weak)))+"。";
  const draw=r.drawdown!=null && r.drawdown>-1 && r.cap?
    '<p>近三年周度最高市值约 '+fmt(r.cap/(1+r.drawdown))+' '+unit(r)+'，当前 '+fmt(r.cap)+' '+unit(r)+'，回撤 '+pct(r.drawdown)+'。图表每月只取最后一个观察，可能错过周度高点。</p>':"";
  return '<div class="evidence"><details><summary>列表第 '+(matches.indexOf(r)+1)+' 位 · '+summary+'</summary>'+
    '<p>'+sortHelp[sort][1]+'</p>'+
    '<p>质量初筛检查近五年盈利、自由现金流、资本回报和近期风险。「质量与回撤」另要求市值从近三年周度高点回落至少 25%。回撤衡量历史跌幅，估值差衡量模型估值与当前市值的距离。</p>'+
    '<p>三项价格检验分别检查偏弱估值、零增长估值和折现率上调 1 个百分点后的估值能否高于市值。</p>'+
    '</details>'+(r.quality?'<p class="'+(weak<0?"caution":"")+'">'+gap+(checks!==3?"尚未通过全部价格检验。":"仍需核实竞争优势与安全边际。")+'</p>':"")+draw+'</div>';
}
function detail(){
  const r=selected;
  if(r?.hk){priceTrial=null;return hkDetail(r);}
  if(!r){
    priceTrial=null;
    if(view==="cash" && (active==="零增长仍低估" || active==="高现金流低预期")){
      $("detail").innerHTML='<div class="empty"><h3>'+lang("当前条件下没有公司通过","No company passes the current tests")+'</h3><p>'+lang("可点「"+(usCash?"全部美股":"全部 A 股")+"」并排比较各项指标，或检查搜索及行业条件。","Open the full market group to compare measures, or review search and industry filters.")+'</p></div>';return;
    }
    $("detail").innerHTML='<div class="empty"><h3>'+lang("本组暂无结果","No matches in this group")+'</h3><p>'+t(active==="价格复核"?"尚无企业同时通过质量和三项价格对照。可以先看「质量与回撤」，逐家核查分歧。":"试试其他分组或重置筛选。")+'</p></div>';return;
  }
  const capLabel=r.cap!=null?"当前市值（收盘）":r.screenCap!=null?"筛选参考市值":"当前市值待核";
  const tags=r.routes.concat(r.group, r.quality && r.trough ? ["经营承压"] : [], groups["低于基准"](r)?["低于基准"]:[]).map(v=>'<span class="tag">'+t(v)+'</span>').join("")+r.checks.map(v=>'<span class="tag warn">'+t(v)+'</span>').join("");
  $("detail").innerHTML='<div class="spread head"><div><small>'+esc(r.code)+'　'+esc(t(r.board))+' · '+esc(t(r.industry))+'</small><h2>'+esc(r.name)+'</h2><div class="tags">'+tags+'</div></div><div class="price"><small>'+t(capLabel)+' · '+unit(r)+'</small><strong>'+money(r.cap??r.screenCap)+'</strong><small>'+r.date+'</small></div></div>'+
    (r.cap==null?'<p class="tag warn">'+esc(t(r.capNote||"市值待核"))+lang("，不计算估值差和回撤。",". Valuation gaps and drawdowns are unavailable.")+'</p>' :'')+
    (r.usd?marketBasis(r)+usSummary(r):"")+
    (view==="cash"?cashEvidence(r):r.usd?"":evidence(r))+
    '<details id="pricePanel"></details>'+
    '<div class="tabs">'+[[0,"企业质量"],[3,"真实现金流"],[4,"股东回报"],[1,"估值检验"],[5,"隐含回报与资产"],[6,"AI 冲击"],[2,"财务与原文"]].map(([i,title])=>'<button data-tab="'+i+'" aria-selected="'+(tab===i)+'">'+t(title)+'</button>').join("")+'</div><section id="body"></section>'+
    '<p class="bottom">'+lang("合并报表","Consolidated")+' · '+esc(r.period || t("报告期待核"))+lang("　披露 "," · Filed ")+link(r.source)+(r.asof?lang("　财务截止 "," · Data through ")+esc(r.asof):'')+(r.listed?lang("　上市 "," · Listed ")+esc(r.listed):'')+'</p>';
  renderPricePanel(r);
  if(r.usd)bindUSTrial(r);
  $("detail").querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab=+b.dataset.tab;detail();});
  if(tab===5){Research.render(r,snapshot);return;}
  if(tab===6){Research.renderAI(r);return;}
  if(tab===3){cashTab(r);return;}
  if(tab===4){ownerTab(r);return;}
  if(tab===1){valuation(r);valuationExtras(r);return;}
  if(tab===2){financials(r);return;}
  const note=r.quality?(r.pullback?(r.trough?"市值回落与利润率承压同时出现。先核实客户、份额与单价能否恢复。":"市值已明显回落，利润率尚未触及承压线。核查市场担心的是未来竞争还是短期消息。"):r.trough?"利润率已承压，市值未触及回撤线或缺少可比记录。重点核实成本、单价和市场份额。":"历史经营质量通过初筛。先检查再投资机会和管理层资本配置。"):r.group==="轻资产观察"?"现金持续为正且资本支出较轻。投入资本口径待核，需查预收、续费和研发投入。":r.group==="先查风险"?"历史质量有线索，但当前风险项未过关。先核实上方标记的风险。":"先厘清盈利模式及约束条件。缺失数据不会按零处理。";
  $("body").innerHTML=metrics(r.usd?[[lang("TTM 收入","TTM revenue ($bn)"),money(r.sales)],["经营利润率",pct(r.margin)],[lang("TTM 自由现金流","TTM FCF ($bn)"),money(r.fcf)],[lang("TTM 资本开支","TTM capex ($bn)"),money(r.capex)]]:
    [["五年 ROIC 中位数",pct(r.median_roic)],["正自由现金流年数",r.positive==null?"—":r.positive+" / 5"],["三年现金转化",pct(r.conversion)],["利润率较五年中位",points(r.margin_gap)]])+
    '<div class="plot"><div class="spread"><h3 id="chartTitle"></h3><select id="series" aria-label="'+t("图表指标")+'"></select></div><div id="chart"></div></div>'+
    '<div class="guide"><h3>'+lang("低谷还是长期变化？","Temporary pressure or lasting change?")+'</h3><p>'+t(note)+'</p></div>'+
    r.routes.map(k=>'<div class="copy"><b>'+t(k)+'　</b>'+t(methods[k][0])+'<br><b>'+lang("反证","What would change the view")+'　</b>'+t(methods[k][1])+'</div>').join("");
  const items=["营业收入","经营利润率","自由现金流","经营 ROIC"];if(r.monthly.length>1)items.unshift("市值");
  $("series").replaceChildren(...items.map(k=>new Option(t(k),k)));
  $("series").value=items.includes(series)?series:items[0];
  $("series").onchange=()=>{series=$("series").value;chart(r);};chart(r);
}
function chart(r){
  const k=$("series").value, idx=["","营业收入","经营利润率","自由现金流","经营 ROIC"].indexOf(k);
  const data=k==="市值"?r.monthly:r.history.slice().reverse().map(a=>[a[0],a[idx]]);
  const show=[2,4].includes(idx)?pct:money;
  const vals=data.map(a=>a[1]).filter(Number.isFinite);
  $("chartTitle").textContent=(k==="市值"?lang("每月最后观测 · ","Monthly · "):lang("近五财年 · ","5 fiscal years · "))+t(k)+" / "+(show===pct?"%":unit(r));
  if(vals.length<2){$("chart").innerHTML='<p class="empty">'+lang("可用观察不足","Insufficient history")+'</p>';return;}
  const lo=Math.min(...vals),hi=Math.max(...vals);
  const x=i=>i*590/(data.length-1)+5,y=v=>hi===lo?72:133-120*(v-lo)/(hi-lo);
  let path="",dots="";
  data.forEach(([dt,v],i)=>{if(v==null)return;
    path+=(i && data[i-1][1]!=null?"L":"M")+x(i)+","+y(v);
    dots+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="'+(i===data.length-1?4:2.7)+'"><title>'+dt+' · '+show(v)+'</title></circle>';
  });
  $("chart").innerHTML='<svg viewBox="0 0 600 145" preserveAspectRatio="none" role="img" aria-label="'+t(k)+lang("走势"," trend")+'"><path d="M5 13H595 M5 73H595 M5 133H595" stroke="#dce4df" stroke-dasharray="4 4"/><path d="'+path+'" stroke="#17674f" stroke-width="2.6" vector-effect="non-scaling-stroke" fill="none"/><g fill="#17674f">'+dots+'</g></svg><div class="spread"><span>'+data[0][0].slice(0,7)+' · '+show(data[0][1])+'</span><span>'+(k==='市值'?lang('月度高点 ','Monthly high '):lang('高 ','High '))+show(hi)+'</span><span>'+data.at(-1)[0].slice(0,7)+' · '+show(data.at(-1)[1])+'</span></div>';
}
function flatReview(r){
  const f=r.flat,b=f.bridge;
  return '<h3>'+lang("零增长试算 · ","Zero-growth scenarios · ")+t(b?"股权试算":"仅经营价值")+' · '+unit(r)+'</h3>'+
    '<p class="copy">'+lang("主模型待核事项　","Primary model on hold · ")+esc(t(r.pending))+'</p>'+
    table([lang("情景","Case"),"经营利润率","WACC",lang("经营价值","Operations"),lang("归母股权","Equity")],
      ["偏弱","基准","偏强"].map((k,i)=>[t(k),pct(f.margins[i]),pct(f.rates[i]),money(f.operating[i]),money(f.equity?.[i])]))+
    '<div class="guide"><p>'+(b?lang(
      "从经营价值扣除债务 "+money(b.debt)+" 和其他索取权 "+money(b.claims)+"，对扣除经营备用金后的现金 "+money(b.surplus)+" 分别计入 0%、25%、50%。股权价值最低列零，零表示无正下沿。",
      "Deduct debt of "+money(b.debt)+" and other claims of "+money(b.claims)+". Credit 0%, 25% or 50% of surplus cash of "+money(b.surplus)+". Zero indicates no positive equity floor."):
      lang("少数股东或优先索取权尚未核清，经营价值不能直接与股票市值比较。",
        "Minority or senior claims remain unresolved. Do not compare operating value with market cap."))+'</p></div>'+
    '<p class="copy">'+lang("固定滚动收入 "+amount(r.sales,r)+"，经营价值＝收入 × 利润率 ×（1 − 税率 "+pct(f.tax)+"）÷ WACC。基准取当前与五年中位利润率较低值，偏弱再打八折，偏强用五年中位数。假设维持性开支等于折旧摊销，营运资金不变。若维持投入上升或利润持续下滑，重估。独立草稿，不参与价格检验。",
      "Hold TTM sales at "+amount(r.sales,r)+". Operating value = sales × margin × (1 − tax of "+pct(f.tax)+") / WACC. Base uses the lower of TTM and five-year median margins. Bear uses 80% of base, bull uses the median. Maintenance capex equals D&A with flat working capital. Revisit if upkeep rises or margins erode. Excluded from price tests.")+'</p>'+
    (f.prior?'<p class="copy">'+lang("上年同期合并利润表及现金流量表　","Prior-year interim consolidated income and cash flow statements · ")+link(f.prior)+'</p>':"")+
    '<p class="copy">'+lang("历年合并报表见「财务与原文」。税率按近三年有效税率中位数估算，限于 10% 至 30%。","See Financials for annual filings. The three-year median valid tax rate is bounded at 10–30%.")+'</p>';
}
function valuation(r){
  const [low,base,high]=r.values;
  if(r.flat){$("body").innerHTML=flatReview(r);return;}
  if(r.illustration){$("body").innerHTML='<p class="copy">'+lang("仅用于示例校准，未形成独立估值。","Illustration only. No independent valuation.")+'</p>';return;}
  if(base==null){$("body").innerHTML='<div class="guide"><h3>'+t("暂不估值")+'</h3>'+esc(t(r.pending))+'</div>'+r.routes.map(k=>'<p class="copy">'+t(methods[k][0])+'</p>').join("");return;}
  const delta=v=>r.modelDate===r.date && r.cap && v!=null?pct(v/r.cap-1):"—";
  const tests=[["偏弱",low],["基准",base],["偏强",high],["零增长对照",r.power],["折现率上调 1 个百分点",r.stress],["稳定 ROIC 回落或升至 WACC",r.competition]];
  $("body").innerHTML='<p class="muted">'+esc(t(({dcf:"DCF",residual_income:"剩余收益",rnpv:"风险调整净现值"})[r.method]||r.method))+lang(" 情景草稿 · "," scenarios · ")+r.modelDate+lang(" · 归母股权价值 · "," · Equity attributable to parent · ")+unit(r)+'</p>'+
    table(["对照项目",lang("金额（"+unit(r)+"）","Value ("+unit(r)+")"),"相对市值"],[[t(r.cap==null?"筛选参考市值":"当前市值"),money(r.cap??r.screenCap),t(r.cap==null?"不可比":"比较基准")],...tests.map(([k,v])=>[t(k),money(v),delta(v)])])+
    metrics([["基准 WACC",pct(r.wacc)],["终值占比",pct(r.terminal)],["隐含 EBIT 利润率",pct(r.modelDate===r.date?r.implied:null)],["融资缺口",money(r.gap)]])+
    '<p class="copy">'+(r.modelDate!==r.date?lang("模型日和市值日不同，需先更新假设。","Dates differ. Update model assumptions before comparing. "):"")+
    lang("相对市值为估值除以可比市值减一。隐含利润率固定显式现金流和稳定首年收入。","Gap equals valuation divided by comparable market cap minus one. Implied margins hold projected cash flows and first-year terminal revenue fixed.")+
    (r.funding?lang("估计为融资前价值，需另核实稀释。"," This pre-financing estimate requires a dilution check."):"")+(low===0?lang("偏弱情景没有正下沿。"," The bear case has no positive floor."):"")+'</p>'+
    (r.power!=null&&r.modelDate===r.date?'<div class="guide"><h3>'+lang("如果收入停止增长","What if revenue stops growing?")+'</h3><p>'+
      lang("用当前滚动收入和五年经营利润率中位数 "+pct(r.normal_margin)+"，假定维护开支等于折旧摊销、营运资金不变，按基准 WACC 折现并沿用权益调整。该对照不代表清算价值。",
        "This scenario uses trailing revenue and a five-year median operating margin of "+pct(r.normal_margin)+". Maintenance capex equals depreciation and amortization. Working capital is flat. The model retains base WACC and equity adjustments. This does not estimate liquidation value.")+
      '</p>'+(priceChecks(r)==null?'<div class="field"><label for="discount">'+t("市值压力测试")+'</label><input type="range" id="discount" min="-50" max="50" value="0" step="5"><output id="test"></output></div><p id="whatif"></p>':'')+'</div>':'');
  if($("discount")){
    const update=()=>{
      const move=Number($("discount").value), cap=r.cap*(1+move/100);
      $("test").textContent=move+"%";
      $("whatif").textContent=r.cap?lang("假设市值 ","At a market cap of ")+amount(cap,r)+lang("，零增长价值相对该市值为 ",", the zero-growth gap is ")+pct(r.power/cap-1)+lang("。","."):lang("市值不可比，暂不计算差额。","No comparable market cap is available.");
    };
    $("discount").disabled=!r.cap;$("discount").oninput=update;update();
  }
}
function financials(r){
  $("body").innerHTML='<h3>'+lang("滚动十二个月 · ","Trailing twelve months · ")+unit(r)+'</h3>'+metrics([["营业收入",money(r.sales)],["收入同比",pct(r.growth)],["经营利润率",pct(r.margin)],["自由现金流",money(r.fcf)]])+
    metrics([["经营现金流",money(r.cfo)],["现金资本开支",money(r.capex)],["期末有息债务估计",money(r.debt)],["债务 / 经营现金流",r.debt_cfo==null?"—":fmt(r.debt_cfo)+"×"]])+
    table(["财年","收入","经营利润率","自由现金流","ROIC","披露日"],r.history.map(a=>[a[0].slice(0,4),money(a[1]),pct(a[2]),money(a[3]),pct(a[4]),link(a[5])]))+
    '<p class="copy">'+lang("原文定位到合并利润表、现金流量表、资产负债表与补充资料。自由现金流为观察值，经营 ROIC 为估算值。缺失、待核实或不适用的数值以 — 标记。","See the consolidated income statement, cash flow statement, balance sheet and supplementary disclosures. Free cash flow is observed and operating ROIC is estimated. A dash means missing, unverified or inapplicable.")+'</p>';
}
let initialLanguage="zh-CN";
$("portfolioButton").onclick=()=>Research.openPortfolio(rows);
try{initialLanguage=localStorage.getItem(storageKey)||initialLanguage;}catch{}
const params=new URLSearchParams(location.search),entryCode=params.get("code")?.toUpperCase();
if(entryCode)selected=rows.find(r=>r.code===entryCode);
setView(params.get("market")==="hk"?"hk":params.get("view"),false,params.get("market")==="us"||!!selected?.usd);
setLanguage(initialLanguage);
if(entryCode&&selected?.code===entryCode){
  const button=$("list").querySelector('[aria-pressed="true"]');
  if(button)$("list").scrollTop=button.offsetTop-$("list").firstElementChild.offsetTop;
  if((selected.usd||selected.hk) && matchMedia("(max-width:760px)").matches)$("detail").scrollIntoView();
}

// HK observations are in CNY 100m. Keep local quotes and A/H group values distinct.
function hkMethod(r){
  if(r.method==="dcf")return r.shared?lang("A/H 共用 DCF","A/H group DCF"):t("三情景 DCF");
  if(r.method==="roe")return lang("净资产 · ROE","Book · ROE");
  if(r.method==="flat")return t("股权试算");
  if(r.runway!=null)return t("现金消耗");
  if(Number.isFinite(r.power))return t("零增长对照");
  return t("证据待补");
}
function hkDetail(r){
  const L=lang, meta=snapshot.hkMeta, fx=meta.fx, rate=fx.rates[r.quoteCurrency];
  const quote=r.quoteCurrency+" "+fmt(r.close,3), u=unit(r);
  const p=txt=>'<p class="copy">'+txt+'</p>',heading=txt=>'<h3>'+txt+'</h3>';
  const fig=(k,v)=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>';
  const fmtAmount=v=>Number.isFinite(v)?amount(v,r):"—";
  const exact=Number.isFinite, flat=exact(r.power), mature=lowerYield(r);
  const lag=r.modelDate&&r.modelDate!==r.date;
  const facts=link(r.source);
  const alias=rows.find(x=>x.code===r.aCode&&!x.hk);
  const hPrice=r.close*rate/r.ratio;
  const share=L("股"," shares");
  let out='<div class="spread head"><div><small>'+esc(r.code)+'.HK · '+t(r.board)+' · '+esc(r.english)+'</small><h2>'+esc(r.name)+'</h2>'+
    '<div class="tags"><span class="tag">'+quote+'</span><span class="tag">'+hkMethod(r)+'</span>'+
    (r.aCode?'<span class="tag">A/H</span>':'')+(!r.traded?'<span class="tag warn">'+L("当日无成交 · 沿用报价","No trades · last quote")+'</span>':'')+
    '</div></div><div class="price"><small>'+L("总市值 · ","Market cap · ")+u+'</small><strong>'+money(r.cap)+'</strong><small>'+r.date+'</small></div></div>';
  if(r.aCode){
    out+=p((alias?'<a href="?code='+r.aCode+'">'+esc(alias.name)+' '+r.aCode+' ↗</a>':r.aCode)+
      (r.aClose?'　A ¥'+fmt(r.aClose)+(r.aQuoteDate?" ("+r.aQuoteDate+")":"")+' · H ¥'+fmt(hPrice)+'　'+L("H 相对 A ","H vs A ")+pct(hPrice/r.aClose-1):L(" · 无同日 A 股价，按 H 股价折算"," · H-implied, no same-day A price"))+
      (r.alternativeCap?'<br>'+L("两地股本口径待复核。按 A 股股本重算为 ","Share counts differ. Using the A-share total gives ")+fmtAmount(r.alternativeCap):""));
  }
  out+='<section id="hkReview" class="usSummary">'+heading(L("静瑞思路 · 港股现金流复核","Jingrui approach · HK cash checks"));
  if(r.period)out+='<small>'+L("财务期末 ","Period end ")+r.period+(r.latestPeriod>r.period?L(" · 更新一期明细待核"," · Newer period incomplete"):"")+
     (lag?L(" · 沿用集团估值日 "," · Group model dated ")+r.modelDate:"")+'</small>';
  if(!r.finance){
    out+='<div class="usFigures">'+fig(L("近十二个月现金收益率","Trailing FCF yield"),yieldText(r.cashYield))+
      fig(L("三财年中位现金收益率","3Y median FCF yield"),yieldText(r.medianYield))+
      fig(L("零增长市值覆盖率","Flat-sales coverage"),flat?pct(r.power/r.cap):"—")+'</div>';
    if(r.fcf<0)out+=p(L("最近十二个月现金流为负，先核对回款、资本开支和融资。","Negative trailing FCF. Review collections, capital spending and funding."));
    else if(mature!=null)out+=p(mature>=.06?L("双期均达到 6% 观察线，还需核实现金可分配性和债务。","Both yields reach 6%. Verify distributions and leverage."):L("至少一期低于 6% 观察线，需核实增长和现金转化。","At least one yield falls below 6%. Check growth and cash conversion."));
    else out+=p(L("双期现金流证据不全，缺项留空。","Insufficient evidence for both cash yields. Missing inputs are left blank."));
    out+='<details class="hkMath"><summary>'+L("计算过程与 6% 假设","Calculation and 6% sensitivity")+'</summary>'+
      p(L("自由现金流取经营现金流减现金资本开支。按财年加本期累计减上年同期滚动，财年末直接取全年。","FCF equals operating cash less cash capex. TTM uses FY plus YTD minus prior YTD, or FY alone at year-end."))+
      (exact(r.fcf)?p(money(r.cfo)+" − "+money(r.capex)+" = "+money(r.fcf)+"　/　"+money(r.fcf)+" ÷ "+money(r.cap)+" = "+yieldText(r.cashYield)):"")+
      (exact(r.medianFCF)?p(L("最近三年自由现金流中位数","Median of the last three FY cash flows")+" ("+r.history.slice(0,3).map(h=>money(h[3])).join(", ")+") = "+money(r.medianFCF)+"　/　"+money(r.medianFCF)+" ÷ "+money(r.cap)+" = "+yieldText(r.medianYield)):"")+
      p(L("若要求每年产生市值的 6%，需自由现金流 ","At a 6% hurdle, annual FCF required is ")+fmtAmount(.06*r.cap)+
        (mature>0?L("。取两期较低值按 6% 永续资本化，粗略对照为 ",". Capitalising the lower FCF at 6% gives ")+fmtAmount(Math.min(r.fcf,r.medianFCF)/.06):""))+
      p(L("这是现金流敏感性试算。合并现金流未扣全部优先索取权，也未证实可以全额分配。","Sensitivity only. Consolidated FCF precedes some senior claims and may be unavailable to shareholders."))+
      (flat?p(L("零增长股权价值 ÷ 市值","Flat-sales equity ÷ market cap")+"　"+money(r.power)+" ÷ "+money(r.cap)+" = "+pct(r.power/r.cap)):"")+'</details>';
  }else{
    out+=p(L("金融企业的存贷款和投资属于日常经营，工业企业现金收益率和零增长公式不适用。","Lending, deposits and investments are operating items. Industrial FCF and flat-sales checks do not apply."))+
      metrics([[L("期末归属权益","Ending book"),money(r.book)],[L("滚动归属利润","TTM profit"),money(r.profit)],["ROE",pct(r.roe)],[L("市净率","P/B"),r.book>0?fmt(r.cap/r.book)+"×":"—"]]);
  }
  out+='</section><section id="body">';
  if(r.values.length){
    const titles=r.shared?[L("偏弱","Bear"),L("基准","Base"),L("偏强","Bull")]:[L("较低","Lower"),L("基准","Base"),L("较高","Higher")];
    const cases=[[-.03,.8,.13,.01],[0,1,.11,.02],[.03,1.2,.095,.025]];
    const inputs=r.shared?[]:r.finance?["ROE",L("权益成本","Cost of equity")]:[L("年增长","Growth"),L("期末利润率","End margin"),"WACC","g"];
    out+=heading(hkMethod(r)+" · "+r.modelDate+" · "+u);
    if(r.shared)out+=p(L("共用集团经营与股权估值。原模型与披露见 ","Shared group model. See the A listing and filing ")+
       '<a href="?code='+r.aCode+'">'+r.aCode+' ↗</a> · '+link(r.groupSource));
    if(lag)out+=p(L("模型日和港股收盘日不同，保留原值，暂停同日差额比较。","Different model and HK dates. Same-day gaps are withheld."));
    out+=table([L("情景","Case"),...inputs,L("股权价值","Equity"),L("相对市值","Gap")],r.values.map((v,i)=>{
      const [d,s,c,g]=cases[i];
      const params=r.shared?[]:r.finance?[pct(r.roe*s),pct(c)]:[pct(r.growth+d),pct(r.target*s),pct(c),pct(g)];
      return [titles[i],...params,money(v),lag?"—":pct(v/r.cap-1)];
    }));
    if(r.aClose)out+=p(L("按集团股本平摊，基准每股价值为 ","Base value per ordinary share ")+
      "¥"+fmt(r.values[1]*1e8/r.shares)+" / HK$"+fmt(r.values[1]*1e8/r.shares/rate)+
      (lag||r.aQuoteDate?"":L("。相对 A 股价 ",". vs A ")+pct(r.values[1]*1e8/r.shares/r.aClose-1)+L("，相对 H 股价 ",", vs H ")+pct(r.values[1]/r.implied-1)));
    if(!r.shared)out+=p(r.finance?L("假设零增长，期末归属权益 × 情景 ROE ÷ 权益成本。归属权益是普通股资本代理，需复核永续资本、拨备、偿付能力与分红限制。","Zero growth. Ending book × scenario ROE ÷ cost of equity. Check hybrid capital, reserves, solvency and payout limits."):
      L("五年 FCFF 试算，利润率线性过渡，税率 25%，每新增 1.5 元收入投入 1 元，终值再投资率为 g ÷ 12%。增长越快，投入也可能越大。","Five-year FCFF with linear margin transition, 25% tax, 1.5 sales per unit of investment and terminal reinvestment of g ÷ 12%. Growth can reduce value."));
  }
  if(!r.finance&&!r.shared&&flat){
    out+=heading(L("零增长对照","Flat-sales check"))+p(L("收入 × 五年调整利润率中位数 × 税后比例 ÷ WACC ＋ 股权调整，最低取零。","Sales × five-year median adjusted margin × after-tax share ÷ WACC plus the equity bridge, floored at zero."))+
      p(money(r.sales)+" × "+yieldText(r.anchor)+" × 75% ÷ 11% + ("+money(r.bridge)+") ≈ "+fmtAmount(r.power));
  }
  if(r.fundingCases){
    out+=heading(L("现金消耗与融资稀释 · 压力试算","Cash burn and dilution · stress test"))+
      metrics([[L("期末现金","Period cash"),money(r.cash)],[L("年消耗","Annual burn"),money(-r.fcf)],[L("可支撑月数","Months of cash"),fmt(r.runway,1)],[L("反向 DCF 利润率","Reverse DCF margin"),pct(r.required)]])+
      table([L("现金转正前","Until positive FCF"),L("累计缺口","Funding gap"),L("原股东稀释","Dilution")],r.fundingCases.map(([y,g,d])=>[y+L(" 年"," years"),money(g),pct(d)]))+
      p(L("从报表期末起按滚动消耗不变，缺口按当前股价八折增发填补。未纳入期后融资、收购、偿债与现金限制。现金转正和会计盈利可能不同步。","Flat burn from period end. Equity funding at a 20% discount. Excludes subsequent financing, acquisitions, debt service and restrictions. Cash breakeven can differ from accounting profit."))+
      (exact(r.required)?p(L("反向 DCF 假设未来五年收入年增 20%，经营利润率线性变化，反算支撑现有市值的第五年利润率。WACC 11%，永续增长 2%，税率 25%，新增收入与投入比 1.5，终值 ROIC 12%。","Reverse DCF solves the year-five margin required by the price at 20% annual sales growth, linear margins, 11% WACC, 2% perpetual growth, 25% tax, sales/capital 1.5 and terminal ROIC 12%.")):"");
  }
  if(!r.method)out+=p(L("正向估值待核 · ","Forward valuation pending · ")+t(r.pending)+L("。需验证盈利持续性、再投资和股权分配条件。",". Check recurring earnings, reinvestment and equity claims."));
  if(r.source){
    out+=heading(L("合并财务 · ","Consolidated · ")+r.period+" · "+u)+
      p((r.groupCash?L("沿用 A 股集团报表。","Uses the A-share group statements. "):"")+L("原币 ","Filed in ")+r.reportCurrency+L("　披露 "," · Filed ")+facts+
      (r.prior?L("　上年同期 "," · Comparative ")+r.prior[0]+" "+link(r.prior[1]):"")+
      (r.latestPeriod>r.period?L("。新一期 ",". Later period ")+r.latestPeriod+L(" 的完整可比数据待核。"," awaits comparable inputs."):""));
    if(!r.finance)out+=metrics([["营业收入",money(r.sales)],["经营现金流",money(r.cfo)],["现金资本开支",money(r.capex)],["自由现金流",money(r.fcf)]])+
       metrics([[L("经营利润率估计","Est. EBIT margin"),pct(r.margin)],[L("期末现金","Ending cash"),money(r.cash)],[L("债务估计","Est. debt"),money(r.debt)],[L("股权调整","Equity bridge"),money(r.bridge)]]);
    if(r.history.length)out+=table(["财年",...(r.finance?[L("归属利润","Profit")]:["收入",L("估计利润率","Est. margin"),"自由现金流"]),"披露日"],r.history.map(h=>[h[0],...(r.finance?[money(h[4])]:[money(h[1]),pct(h[2]),money(h[3])]),link(h[5])]));
    if(r.groupCash&&r.hkSource)out+=p(L("港交所集团披露 ","Group filing at HKEX ")+link(r.hkSource));
    if(!r.finance&&!r.groupCash)out+=p(L("经营溢利扣正的其他收益。保留两个月经营成本后，以剩余现金减可识别债务和少数权益绝对值。受限资金、漏列负债与维持性再投资增加均会削弱估值。","Operating profit excludes positive other gains. Cash above two months of costs less identified debt and absolute minority interests. Restrictions, omitted debt or heavier maintenance spending can lower value."));
  }
  if(r.prospectus)out+=p(L("上市文件 · 会计师报告 ","Prospectus · Accountants’ report ")+link(r.prospectus));
  out+=p(L("数据取自东方财富港股财务表及港交所披露索引。原文见合并利润表、现金流量表及财务状况表。未逐项人工审阅，缺项或不适用显示为 —。","Eastmoney statements and HKEX filing index. See the consolidated profit, cash flow and financial position statements. Automated extraction. Dashes indicate unavailable or inapplicable items."));
  out+='</section><div class="bottom">'+link([L("主板名单","HKEX list"),meta.list])+" · "+link([L("腾讯行情","Quote"),"https://qt.gtimg.cn/q=hk"+r.code])+" · "+link([fx.date+" "+r.quoteCurrency+"/CNY "+fmt(rate,5),fx.source])+
    '<br>'+L("总股本 ","Total ")+fmt(r.shares,0)+share+(r.hShares?" · H "+fmt(r.hShares,0)+share:"")+(r.ratio!==1?" · 1 HDR = "+r.ratio+share:"")+
    '<br>'+L("总市值折合人民币严格超过 100 亿元，双柜台去重。A/H 按两地股数与价格合计。","Above CNY 10bn, dual counters removed. A/H cap uses share counts and prices by venue.")+'</div>';
  $("detail").innerHTML=out;
}
