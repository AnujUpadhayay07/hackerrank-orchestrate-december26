import { useLocation } from "react-router-dom";
import { ArrowLeft, Construction } from "lucide-react";

const pageNames = {
  "/run-agent": ["Run Agent", "Configure and execute the campaign optimization agent."],
  "/campaigns": ["Campaign Analysis", "Explore campaign performance, objectives and decision metrics."],
  "/allocations": ["Budget Allocation", "Inspect budget recommendations and allocation constraints."],
  "/experiments": ["A/B Testing", "Compare experiment arms and review test evidence."],
  "/creatives": ["Creative Analysis", "Review creative performance and recommendations."],
  "/evidence": ["Evidence Viewer", "Trace decisions back to their supporting source records."],
  "/evaluation": ["Evaluation", "Review output quality, validation checks and evaluation results."],
  "/history": ["Run History", "Browse previous agent runs and generated results."],
  "/settings": ["Settings", "Manage local workspace and API configuration."]
};

export default function Placeholder() {
  const location = useLocation();
  const [title, description] = pageNames[location.pathname] || ["Workspace", "Workspace tools."];
  return <div className="placeholder-page">
    <div className="eyebrow">ORCHESTRATE WORKSPACE</div>
    <h1>{title}</h1><p>{description}</p>
    <div className="placeholder-card"><div className="placeholder-icon"><Construction size={22}/></div><h3>{title} workspace</h3><p>This section is being built. Its working interface and dataset integration will be added in the next implementation step.</p><button className="secondary-button" onClick={() => window.location.href="/"}><ArrowLeft size={15}/> Back to overview</button></div>
  </div>;
}
