import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart, ShieldCheck, Sparkles, Crown, Check, ArrowUpRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { MembershipPlan, MembershipSubscription } from '../lib/app-types';

export function MembershipPage({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const [requestPlan, setRequestPlan] = useState<'premium'|'vip'>('premium');
  const paymentFormRef = useRef<HTMLElement | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('mtn_momo');
  const [transactionReference, setTransactionReference] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0,10));
  const [proofFile, setProofFile] = useState<File|null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [subscription, setSubscription] = useState<MembershipSubscription | null>(null);
  const [period, setPeriod] = useState<'monthly' | 'yearly' | 'lifetime'>('monthly');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase) { if (active) { setNotice('Membership services are not configured. Please try again later.'); setLoading(false); } return; }
      const [{ data: planRows, error: planError }, { data: authData }] = await Promise.all([
        supabase.from('membership_plans').select('id,name,description,benefits,monthly_price_rwf,yearly_price_rwf,lifetime_price_rwf,sort_order').eq('is_active', true).order('sort_order'),
        supabase.auth.getUser()
      ]);
      if (!active) return;
      if (planError) { setNotice(`Could not load membership packages: ${planError.message}`); setLoading(false); return; }
      setPlans((planRows ?? []).map((row: any) => ({ ...row, benefits: Array.isArray(row.benefits) ? row.benefits : [] })) as MembershipPlan[]);
      const user = authData.user;
      setSignedIn(Boolean(user));
      if (user) {
        const [{ data, error }, { data: history }] = await Promise.all([
          supabase.from('member_subscriptions').select('plan_id,billing_period,status,starts_at,ends_at').eq('user_id', user.id).maybeSingle(),
          supabase.from('membership_payment_transactions').select('id,plan_id,billing_period,amount_rwf,status,provider_reference,created_at,rejection_reason').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20)
        ]);
        if (!active) return;
        if (error) setNotice(`Could not load your current membership: ${error.message}`);
        else setSubscription(data as MembershipSubscription | null);
        setPaymentHistory(history ?? []);
      }
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);
  const currentPlan = subscription?.status === 'active' ? subscription.plan_id : 'free';
  const priceFor = (plan: MembershipPlan) => period === 'monthly' ? plan.monthly_price_rwf : period === 'yearly' ? plan.yearly_price_rwf : plan.lifetime_price_rwf;
  const formatPrice = (price: number | null) => price === null ? 'Not available' : price === 0 ? 'Free' : `RWF ${price.toLocaleString('en-RW')}`;
  const submitPaymentRequest = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !signedIn) { setNotice('Please sign in before requesting a paid membership.'); return; }
    if (!proofFile) { setNotice('Please attach your payment proof.'); return; }
    if (proofFile.size > 5 * 1024 * 1024) { setNotice('Payment proof must be 5 MB or smaller.'); return; }
    const allowed = ['image/jpeg','image/png','image/webp','application/pdf'];
    if (!allowed.includes(proofFile.type)) { setNotice('Upload a JPG, PNG, WEBP or PDF payment proof.'); return; }
    setSubmittingPayment(true); setNotice('');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Please sign in again.');
      const safeName = proofFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from('membership-payment-proofs').upload(path, proofFile, { contentType: proofFile.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: rpcError } = await supabase.rpc('submit_manual_membership_payment', {
        p_plan_id: requestPlan, p_billing_period: period, p_payment_method: paymentMethod,
        p_transaction_reference: transactionReference.trim(), p_payer_phone: payerPhone.trim() || null,
        p_payment_date: paymentDate, p_proof_path: path
      });
      if (rpcError) { await supabase.storage.from('membership-payment-proofs').remove([path]); throw rpcError; }
      setNotice('Your payment request has been submitted for administrator review. Your current membership remains unchanged until approval.');
      setTransactionReference(''); setPayerPhone(''); setProofFile(null);
      const { data: rows } = await supabase.from('membership_payment_transactions').select('id,plan_id,billing_period,amount_rwf,status,provider_reference,created_at,rejection_reason').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20);
      setPaymentHistory(rows ?? []);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not submit payment request.'); }
    finally { setSubmittingPayment(false); }
  };
  return <div className="app-page"><HeaderComponent /><main className="wrap kl-membership-page">
    <section className="kl-membership-hero"><div className="eyebrow"><Crown size={15}/> Memberships</div><h1>Make every connection <span>count.</span></h1><p>Choose the KithaLovers experience that fits you. Start free and upgrade whenever you're ready.</p><div className="kl-membership-current">{signedIn ? <>Your current plan: <strong>{currentPlan.toUpperCase()}</strong>{subscription?.ends_at && <span> · Renews or expires {new Date(subscription.ends_at).toLocaleDateString()}</span>}</> : <>Everyone is welcome. <Link to="/signup">Create a free account <ArrowUpRight size={14}/></Link></>}</div></section>
    <div className="kl-membership-period" role="group" aria-label="Billing period">{(['monthly','yearly','lifetime'] as const).map(value=><button type="button" key={value} className={period===value?'active':''} onClick={()=>setPeriod(value)}>{value==='monthly'?'Monthly':value==='yearly'?'Yearly':'Lifetime'}{value==='yearly'&&<small>Save more</small>}</button>)}</div>
    {loading ? <div className="notice">Loading membership packages…</div> : plans.length===0 ? <div className="notice" role="status">{notice || 'No membership packages are currently available.'}</div> : <div className="kl-membership-grid">{plans.map(plan=>{const price=priceFor(plan);const isCurrent=plan.id===currentPlan;return <article className={`kl-plan-card kl-plan-${plan.id} ${plan.id==='premium'?'featured':''}`} key={plan.id}>
      {plan.id==='premium'&&<div className="kl-plan-ribbon">POPULAR CHOICE</div>}
      <div className="kl-plan-heading"><span className="kl-plan-icon">{plan.id==='vip'?<Crown size={21}/>:plan.id==='premium'?<Sparkles size={21}/>:<Heart size={21}/>}</span><h2>{plan.name}</h2></div>
      <p className="kl-plan-description">{plan.description}</p><div className="kl-plan-price"><strong>{formatPrice(price)}</strong>{price!==null&&price>0&&<span>/{period==='monthly'?'month':period==='yearly'?'year':'one time'}</span>}</div>
      <div className="kl-plan-divider"/><h3>What's included</h3><ul>{plan.benefits.map((benefit,index)=><li key={`${plan.id}-${index}`}><Check size={16}/><span>{benefit}</span></li>)}</ul>
      {isCurrent ? <button className="kl-plan-action current" type="button" disabled>Current membership</button> : plan.id==='free' ? <button className="kl-plan-action secondary" type="button" disabled>{currentPlan==='free'?'Your free plan':'Included with every account'}</button> : <button className="kl-plan-action" type="button" onClick={()=>{if(!signedIn){window.location.href='/login?redirect=/membership';return;}setRequestPlan(plan.id as 'premium'|'vip');setNotice(`You've selected the ${plan.name} plan. Complete the manual payment details below to submit it for review.`);window.setTimeout(()=>paymentFormRef.current?.scrollIntoView({behavior:'smooth',block:'start'}),50);}}> {signedIn?'Choose this plan':'Sign in to upgrade'} <ArrowRight size={16}/></button>}
    </article>})}</div>}
    {signedIn && <section ref={paymentFormRef} className="connection-section settings-panel kl-payment-form-panel" style={{marginTop:28}}>
      <h2>Request a paid membership</h2><p className="settings-help">Before paying, contact the KithaLovers administrator to obtain the current official receiving number or bank account details. Pay using MTN Mobile Money, Airtel Money, bank transfer or bank card, then submit your transaction reference and proof. Your plan changes only after an administrator verifies the payment. Card payments are also reviewed manually at this stage; no payment is charged inside KithaLovers.</p>
      <form onSubmit={submitPaymentRequest} className="stage25-form" style={{display:'grid',gap:12,maxWidth:680}}>
        <label>Package<select value={requestPlan} onChange={e=>setRequestPlan(e.target.value as 'premium'|'vip')}><option value="premium">Premium</option><option value="vip">VIP</option></select></label>
        <label>Payment method<select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}><option value="mtn_momo">MTN Mobile Money</option><option value="airtel_money">Airtel Money</option><option value="bank_transfer">Bank transfer</option><option value="card">Bank card</option></select></label>
        <label>Transaction reference<input required minLength={4} value={transactionReference} onChange={e=>setTransactionReference(e.target.value)} placeholder="Enter the transaction ID/reference"/></label>
        <label>Payer phone number (if Mobile Money)<input value={payerPhone} onChange={e=>setPayerPhone(e.target.value)} placeholder="07XXXXXXXX"/></label>
        <label>Payment date<input type="date" required max={new Date().toISOString().slice(0,10)} value={paymentDate} onChange={e=>setPaymentDate(e.target.value)}/></label>
        <label>Payment proof (JPG, PNG, WEBP or PDF; max 5 MB)<input type="file" required accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>setProofFile(e.target.files?.[0] ?? null)}/></label>
        <button className="button" type="submit" disabled={submittingPayment}>{submittingPayment?'Submitting request…':'Submit payment for review'}</button>
      </form>
    </section>}
    {signedIn && <section className="connection-section settings-panel" style={{marginTop:22}}><h2>Payment request history</h2>{paymentHistory.length===0?<p className="settings-help">You have not submitted a payment request yet.</p>:<div style={{overflowX:'auto'}}><table className="admin-table"><thead><tr><th>Package</th><th>Period</th><th>Amount</th><th>Reference</th><th>Status</th><th>Date</th></tr></thead><tbody>{paymentHistory.map(row=><tr key={row.id}><td>{String(row.plan_id).toUpperCase()}</td><td>{row.billing_period}</td><td>RWF {Number(row.amount_rwf).toLocaleString('en-RW')}</td><td>{row.provider_reference}</td><td>{row.status==='successful'?'Approved':row.status==='failed'?'Rejected':'Pending review'}{row.rejection_reason&&<small style={{display:'block'}}>{row.rejection_reason}</small>}</td><td>{new Date(row.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</section>}
    {notice && plans.length>0 && <div className="notice kl-membership-notice" role="status">{notice}</div>}
    <section className="kl-membership-footnote"><ShieldCheck size={21}/><div><strong>Your safety is never a paid feature.</strong><p>Blocking, reporting, and essential account safety tools remain available to every member, including Free members.</p></div></section>
  </main></div>;
}

export function AdminMembershipPaymentsPage({ HeaderComponent }: { HeaderComponent: React.ComponentType }) {
  const [allowed,setAllowed] = useState(false); const [checking,setChecking] = useState(true);
  const [rows,setRows] = useState<any[]>([]); const [notice,setNotice] = useState(''); const [busyId,setBusyId] = useState(''); const [reason,setReason] = useState<Record<string,string>>({});
  const load = async () => { if(!supabase)return; const {data,error}=await supabase.from('membership_payment_transactions').select('id,user_id,plan_id,billing_period,amount_rwf,provider_reference,payment_method,payer_phone,payment_date,proof_path,status,created_at,rejection_reason').eq('provider','manual').order('created_at',{ascending:false}).limit(200); if(error)setNotice(error.message); else setRows(data??[]); };
  useEffect(()=>{let live=true; (async()=>{if(!supabase){setNotice('Supabase is not configured.');setChecking(false);return;} const {data:{user}}=await supabase.auth.getUser(); const admin=user?.app_metadata?.role==='admin'; if(live){setAllowed(admin);setChecking(false);if(!admin)setNotice('Administrator access required.');if(admin)await load();}})();return()=>{live=false;};},[]);
  const review = async (id:string,decision:'approve'|'reject') => { if(!supabase)return; setBusyId(id);setNotice('');const {error}=await supabase.rpc('admin_review_manual_membership_payment',{p_payment_id:id,p_decision:decision,p_rejection_reason:reason[id]||null});setBusyId('');if(error)setNotice(error.message);else{setNotice(decision==='approve'?'Payment approved and membership activated.':'Payment request rejected.');await load();}};
  const openProof = async (path:string) => { if(!supabase)return;const {data,error}=await supabase.storage.from('membership-payment-proofs').createSignedUrl(path,60);if(error)setNotice(error.message);else if(data?.signedUrl)window.open(data.signedUrl,'_blank','noopener,noreferrer');};
  if(checking)return <div className="app-page"><HeaderComponent /><main className="wrap"><p>Checking administrator access…</p></main></div>;
  if(!allowed)return <div className="app-page"><HeaderComponent /><main className="wrap"><h1>Administrator access required</h1><p>{notice}</p></main></div>;
  return <div className="app-page"><HeaderComponent /><main className="wrap moderation-page"><div className="app-title"><div><div className="eyebrow">Membership administration</div><h1>Payment requests</h1><p>Verify each payment against your actual Mobile Money or bank statement before approving.</p></div><button className="button button-small" onClick={()=>void load()}>Refresh</button></div>{notice&&<div className="notice" role="status">{notice}</div>}{rows.length===0?<p>No manual payment requests yet.</p>:rows.map(row=><section className="connection-section settings-panel" key={row.id} style={{marginBottom:16}}><h2>{row.plan_id.toUpperCase()} · {row.billing_period}</h2><p><strong>Amount:</strong> RWF {Number(row.amount_rwf).toLocaleString('en-RW')} · <strong>Status:</strong> {row.status}</p><p><strong>Member ID:</strong> {row.user_id}</p><p><strong>Method:</strong> {row.payment_method} · <strong>Reference:</strong> {row.provider_reference}</p><p><strong>Payer:</strong> {row.payer_phone||'Not provided'} · <strong>Payment date:</strong> {row.payment_date||'Not provided'}</p><button className="button button-small" type="button" onClick={()=>void openProof(row.proof_path)}>View private payment proof</button>{row.status==='pending'&&<div style={{display:'grid',gap:10,marginTop:12}}><label>Rejection reason (required only when rejecting)<textarea value={reason[row.id]||''} onChange={e=>setReason(old=>({...old,[row.id]:e.target.value}))}/></label><div style={{display:'flex',gap:10,flexWrap:'wrap'}}><button className="button" disabled={busyId===row.id} onClick={()=>void review(row.id,'approve')}>Approve and activate</button><button className="button button-outline" disabled={busyId===row.id||!(reason[row.id]||'').trim()} onClick={()=>void review(row.id,'reject')}>Reject request</button></div></div>}</section>)}</main></div>;
}

