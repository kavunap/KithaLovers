import { useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export function HelpCenterPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const [openItems, setOpenItems] = useState<number[]>([0]);
  const groups = [
    { title: 'Getting started', items: [
      ['How do I create an account?', 'Choose Create account, register with your email, and follow the prompts to complete your profile. Google sign-in may also be available depending on your project configuration.'],
      ['Why do I need to complete my profile?', 'A complete, accurate profile helps other members understand your interests and makes discovery more useful. Only provide information you are comfortable sharing.'],
      ['Who can use KithaLovers?', 'KithaLovers is intended for adults aged 18 and over. Use accurate details and do not create an account on behalf of someone else.']
    ]},
    { title: 'Discovery and connections', items: [
      ['How does discovery work?', 'The Discover area helps you browse profiles. Availability and profile visibility depend on your settings and the information members have added.'],
      ['What is a connection request?', 'A connection request lets you express interest in connecting. The other member can respond to it; a match is created when the app’s matching flow confirms mutual interest.'],
      ['Where can I see my connections?', 'Open Connections from the main navigation to review your available connections and continue a conversation where messaging is enabled.']
    ]},
    { title: 'Messaging and photos', items: [
      ['Who can I message?', 'Messaging is designed for matched connections. If you cannot open a conversation, check your connection status and whether either account has been blocked or suspended.'],
      ['How do I add or change a profile photo?', 'Use your profile or profile setup controls to upload a photo. Choose an image you have the right to use and avoid uploading private documents or someone else’s image without permission.'],
      ['Why can’t I send a message or request?', 'Check your connection status and internet connection. Some actions may be restricted by account status, privacy settings, blocks, or moderation safeguards.']
    ]},
    { title: 'Privacy and account security', items: [
      ['How do I control profile visibility?', 'Open Account Settings to review the visibility option and other account details available to you. Changes depend on the app’s current settings and policies.'],
      ['How can I secure my account?', 'Open Account Security to review session options and available multi-factor authentication controls. Never share your password or one-time verification codes.'],
      ['Can I export or request deletion of my data?', 'Use the data-management controls in Account Settings to export available account information or submit a deletion request. A request may require administrator review; submitting it does not mean the account has already been deleted.']
    ]},
    { title: 'Safety and support', items: [
      ['How do I block or report someone?', 'Use the block or report controls available on the relevant profile or conversation. Include clear, factual information in a report and avoid sharing unnecessary sensitive details.'],
      ['What happens after I submit a report?', 'Administrators can review reports and decide what action is appropriate. Submitting a report does not guarantee a particular outcome or an immediate response.'],
      ['What if I am in immediate danger?', 'Contact local emergency services or a trusted local support organisation. KithaLovers is not an emergency-response service.']
    ]}
  ];
  let index = -1;
  return <div className="app-page"><HeaderComponent/><main className="discover-app wrap help-page">
    <div className="app-title"><div><div className="eyebrow">KithaLovers support</div><h1>How can we help?</h1><p>Quick answers to common questions about your account, connections, privacy, and safety.</p></div><Link to="/" className="text-link">← Home</Link></div>
    <div className="help-shortcuts">
      <Link to="/settings" className="help-shortcut"><strong>Account settings</strong><span>Profile visibility and data controls →</span></Link>
      <Link to="/security" className="help-shortcut"><strong>Account security</strong><span>Sessions and sign-in protection →</span></Link>
      <Link to="/safety" className="help-shortcut"><strong>Trust &amp; Safety</strong><span>Safer connections and reporting →</span></Link>
    </div>
    {groups.map(group => <section className="connection-section settings-panel help-group" key={group.title}><h2>{group.title}</h2><div className="help-faq-list">{group.items.map(([question, answer]) => { index += 1; const itemIndex = index; const expanded = openItems.includes(itemIndex); return <article className="help-faq" key={question}><button type="button" className="help-question" aria-expanded={expanded} onClick={() => setOpenItems(old => expanded ? old.filter(item => item !== itemIndex) : [...old, itemIndex])}><span>{question}</span><span aria-hidden="true">{expanded ? '−' : '+'}</span></button>{expanded && <p className="help-answer">{answer}</p>}</article>; })}</div></section>)}
    <section className="connection-section settings-panel help-contact"><h2>Still need help?</h2><p>Review the relevant settings or safety guidance first. If you provide support outside the app, use your organisation’s verified support channel and never send passwords or authentication codes.</p><Link to="/safety" className="button button-primary">Visit Trust &amp; Safety <ArrowRight size={16}/></Link></section>
    <p className="moderation-footnote">This Help Center describes common app flows. Exact options may vary as KithaLovers evolves. For urgent danger, contact local emergency services.</p>
  </main></div>;
}
