import { Link } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, Activity, Target, ShieldCheck,
  Layers3, ChartNoAxesCombined, Database, ChevronDown
} from "lucide-react";

const features = [
  { icon: Target, number: "01", title: "Objective-aware decisions", text: "Evaluate campaign decisions against cost per outcome, confirmed outcomes and net value objectives." },
  { icon: Layers3, number: "02", title: "Evidence-backed allocation", text: "Trace every recommendation to its supporting metrics, constraints and source evidence." },
  { icon: ChartNoAxesCombined, number: "03", title: "Campaign intelligence", text: "Review creative recommendations, A/B comparisons and decision metrics in one workspace." },
  { icon: ShieldCheck, number: "04", title: "Transparent reasoning", text: "Understand why a placement receives budget—and why another remains unallocated." }
];

export default function Landing() {
  return <div className="landing">
    <header className="landing-nav">
  <Link to="/" className="landing-brand">
    <span className="landing-brand-icon"><Activity size={20}/></span>
    <span className="landing-brand-copy">
      <span className="landing-brand-name">orchestrate<span className="brand-period">.</span></span>
      <small>CAMPAIGN INTELLIGENCE</small>
    </span>
  </Link>
  <nav className="landing-nav-links">
    <a href="#platform">Platform</a>
    <a href="#how-it-works">How it works</a>
    <a href="#principles">Principles</a>
  </nav>
  <Link to="/overview" className="nav-cta">Open workspace <ArrowUpRight size={15}/></Link>
</header>

    <main>
      <section className="landing-hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="hero-kicker"><span/> CAMPAIGN DECISION INTELLIGENCE</div>
            <h1>Make every<br/>campaign decision<br/><span>count.</span></h1>
            <p className="hero-description">A campaign optimization agent that turns performance evidence, budget constraints and business objectives into transparent allocation decisions.</p>
            <div className="hero-actions">
              <Link to="/overview" className="hero-primary">Explore workspace <ArrowRight size={17}/></Link>
              <a href="#platform" className="hero-secondary">Discover the platform <ArrowUpRight size={15}/></a>
            </div>
            <div className="hero-proof">
              <div className="proof-item"><strong>Evidence-first</strong><span>Decisions grounded in data</span></div>
              <div className="proof-separator"/>
              <div className="proof-item"><strong>Objective-aware</strong><span>Built around campaign goals</span></div>
            </div>
          </div>

          <div className="hero-visual">
            <div className="visual-topline"><span>DECISION WORKSPACE</span><span><i/> SYSTEM READY</span></div>
            <div className="visual-window">
              <div className="visual-window-head"><div><span className="window-dot"/><span className="window-dot"/><span className="window-dot"/></div><span>ALLOCATION REVIEW / 001</span></div>
              <div className="visual-content">
                <div className="visual-label">RECOMMENDATION OVERVIEW</div>
                <div className="visual-main-stat"><strong>Evidence</strong><span>→</span><strong>Decision</strong></div>
                <div className="visual-rule"/>
                <div className="visual-data-row"><span>Campaign objective</span><strong>Cost per outcome</strong></div>
                <div className="visual-data-row"><span>Eligibility check</span><span className="visual-pass">● Passed</span></div>
                <div className="visual-data-row"><span>Evidence status</span><span className="visual-pass">● Confirmed</span></div>
                <div className="visual-rule"/>
                <div className="visual-allocation"><div><span>ALLOCATION DECISION</span><strong>Budget recommendation</strong></div><div className="allocation-symbol"><ArrowUpRight size={19}/></div></div>
                <div className="visual-bar"><span/></div>
                <div className="visual-foot"><span>Transparent rationale</span><span>Evidence linked ↗</span></div>
              </div>
            </div>
            <div className="visual-caption"><span>01 / DECISION FLOW</span><span>MEASURE · EVALUATE · ALLOCATE</span></div>
          </div>
        </div>
        <div className="hero-bottom-line"><span>BUILT FOR CAMPAIGN OPERATIONS</span><span>LOCAL-FIRST · EVIDENCE-LED · OBJECTIVE-DRIVEN</span></div>
      </section>

      <section className="landing-intro" id="platform">
        <div className="section-kicker">THE PLATFORM <span>01 — 03</span></div>
        <div className="intro-grid">
          <h2>Less guesswork.<br/><span>More accountable</span><br/>decisions.</h2>
          <div className="intro-copy"><p>Campaign optimization is not just about spending a budget. It is about knowing which placements qualify, what the evidence supports, and when holding budget back is the right decision.</p><p>Orchestrate brings those decisions into a single, inspectable workflow.</p></div>
        </div>
      </section>

      <section className="landing-features" id="how-it-works">
        <div className="section-kicker">WHAT ORCHESTRATE DOES <span>02 — 03</span></div>
        <div className="features-heading"><h2>One workflow.<br/>Four capabilities.</h2><p>From campaign evidence to allocation decisions, with reasoning you can inspect at every step.</p></div>
        <div className="feature-grid">
          {features.map(item => { const Icon = item.icon; return <article className="feature-card" key={item.number}>
            <div className="feature-card-top"><span>{item.number} / CAPABILITY</span><Icon size={20}/></div>
            <h3>{item.title}</h3><p>{item.text}</p><div className="feature-card-line"/>
          </article>; })}
        </div>
      </section>

      <section className="landing-principles" id="principles">
        <div><div className="section-kicker">A DIFFERENT APPROACH <span>03 — 03</span></div><h2>A recommendation<br/>should come with<br/><span>a reason.</span></h2></div>
        <div className="principles-copy">
          <div className="principle"><Database size={19}/><div><strong>Evidence before action</strong><p>Use available source records and confirmed metrics to support decisions.</p></div></div>
          <div className="principle"><ShieldCheck size={19}/><div><strong>Constraints matter</strong><p>Respect eligibility, limits and budget boundaries before allocating.</p></div></div>
          <div className="principle"><Activity size={19}/><div><strong>Uncertainty stays visible</strong><p>Keep unsupported or unverified decisions clearly distinguishable.</p></div></div>
          <Link to="/overview" className="principles-link">Enter the workspace <ArrowRight size={16}/></Link>
        </div>
      </section>

      <section className="landing-cta">
        <div className="cta-kicker">ORCHESTRATE / CAMPAIGN INTELLIGENCE</div>
        <h2>Bring clarity to<br/>your next decision.</h2>
        <p>Explore the campaign intelligence workspace.</p>
        <Link to="/overview" className="hero-primary">Open workspace <ArrowUpRight size={16}/></Link>
      </section>
    </main>

    <footer className="landing-footer">
      <Link to="/" className="landing-brand footer-brand"><span className="landing-brand-icon"><Activity size={18}/></span><span>orchestrate<span className="brand-period">.</span><small>CAMPAIGN INTELLIGENCE</small></span></Link>
      <span>© 2026 Orchestrate. All rights reserved.</span>
      <a href="#top" onClick={e=>{e.preventDefault();window.scrollTo({top:0,behavior:"smooth"})}}>Back to top ↑</a>
    </footer>
  </div>;
}

