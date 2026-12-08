import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';

export function SafetyCenterPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  return <div className="app-page">
    <HeaderComponent />
    <main className="discover-app wrap moderation-page">
      <div className="app-title">
        <div>
          <div className="eyebrow">KithaLovers trust & safety</div>
          <h1>Your safety, your boundaries.</h1>
          <p>Practical guidance for making respectful connections and using the tools available on KithaLovers.</p>
        </div>
        <Link to="/settings" className="text-link">Privacy settings →</Link>
      </div>

      <section className="connection-section settings-panel">
        <div className="settings-heading">
          <div>
            <h2>Before you connect</h2>
            <p>Take your time. You never owe anyone a reply, personal details, money, or a meeting.</p>
          </div>
        </div>
        <ul className="safety-guide-list">
          <li><strong>Keep personal information private.</strong> Avoid sharing passwords, verification codes, financial information, your home address, or documents with people you have just met.</li>
          <li><strong>Watch for pressure and scams.</strong> Be cautious if someone asks for money, tries to move you quickly to another service, or pressures you to act urgently.</li>
          <li><strong>Meet thoughtfully.</strong> If you choose to meet in person, consider a public place, arrange your own transport, tell someone you trust, and leave if you feel uncomfortable.</li>
          <li><strong>Respect boundaries.</strong> Consent and respect matter online and offline. Stop contact when someone asks you to.</li>
        </ul>
      </section>

      <section className="connection-section settings-panel">
        <div className="settings-heading">
          <div>
            <h2>Block or report a member</h2>
            <p>If an interaction feels unsafe or violates community expectations, use the tools on the relevant profile or conversation when available.</p>
          </div>
        </div>
        <ul className="safety-guide-list">
          <li><strong>Block:</strong> Blocking is intended to prevent further interaction between the accounts in supported areas of the app.</li>
          <li><strong>Report:</strong> Include clear, factual details that help moderators review the concern. Do not include unnecessary sensitive information.</li>
          <li><strong>Follow up:</strong> Administrators can review submitted reports. Submitting a report does not guarantee a particular outcome or an immediate response.</li>
        </ul>
        <p className="moderation-footnote">For immediate danger or an emergency, contact your local emergency services or a trusted local support organisation. KithaLovers is not an emergency-response service.</p>
      </section>

      <section className="connection-section settings-panel">
        <div className="settings-heading">
          <div>
            <h2>Privacy and account control</h2>
            <p>You can manage several account choices from within KithaLovers.</p>
          </div>
        </div>
        <div className="safety-action-grid">
          <Link to="/settings" className="safety-action-card"><strong>Account settings</strong><span>Manage profile visibility and account details.</span><span className="text-link">Open settings →</span></Link>
          <Link to="/security" className="safety-action-card"><strong>Account security</strong><span>Review available sign-in and session security options.</span><span className="text-link">Open security →</span></Link>
          <Link to="/settings" className="safety-action-card"><strong>Data and deletion requests</strong><span>Export available account data or submit an account deletion request.</span><span className="text-link">Manage my data →</span></Link>
        </div>
      </section>

      <section className="connection-section settings-panel">
        <div className="settings-heading">
          <div>
            <h2>Community expectations</h2>
            <p>KithaLovers is for adults seeking respectful friendship, dating, or other mutually welcome connections.</p>
          </div>
        </div>
        <ul className="safety-guide-list">
          <li>No harassment, threats, hate, stalking, impersonation, or unwanted repeated contact.</li>
          <li>No fraud, coercion, sexual exploitation, or requests that pressure others to provide money or private information.</li>
          <li>No sharing another person's private information or images without permission.</li>
          <li>Use accurate information and do not create accounts to evade moderation or a block.</li>
        </ul>
      </section>

      <div className="notice" role="note">
        This Safety Center is guidance, not a guarantee of safety or legal advice. Review and adapt these guidelines, privacy disclosures, and support procedures to your organisation's actual practices and applicable law before public launch.
      </div>
      <p><Link to="/" className="text-link">← Back to KithaLovers home</Link></p>
    </main>
  </div>;
}
