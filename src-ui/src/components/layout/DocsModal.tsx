import { Modal } from '../ui/Modal';
import { Terminal, Shield, Globe, GitBranch } from 'lucide-react';

interface DocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DocsModal({ isOpen, onClose }: DocsModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cloud Lab Documentation & Guide"
      description="Architecture, deployment specifications, and platform commands."
      maxWidth="xl"
    >
      <div className="space-y-6 text-xs text-[#a1a1a1]">
        {/* Architecture overview */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 font-semibold text-[#ededed]">
            <Shield size={14} className="text-purple-400" />
            <span>Isolated Cloud Platform on k3s</span>
          </div>
          <p className="leading-relaxed">
            Cloud Lab is an enterprise-grade self-hosted deployment engine running on the Hostinger VPS.
            Every repository push is built using an isolated BuildKit instance on an unrouted bridge (<code className="text-white">10.88.0.0/16</code>),
            stored in the local registry, and rolled out to Kubernetes with rolling updates and automated health checks.
          </p>
        </div>

        {/* DNS & Domains */}
        <div className="space-y-2 border-t border-[#1f1f1f] pt-4">
          <div className="flex items-center gap-2 font-semibold text-[#ededed]">
            <Globe size={14} className="text-sky-400" />
            <span>Wildcard DNS & Custom Domains</span>
          </div>
          <div className="rounded-lg border border-[#222222] bg-[#080808] p-3 space-y-1.5 font-mono text-[11px]">
            <div><span className="text-[#666666]">Wildcard A:</span> *.lab.convobox.in → 201.18.206.78</div>
            <div><span className="text-[#666666]">Production:</span> https://&lt;project&gt;.lab.convobox.in</div>
            <div><span className="text-[#666666]">Preview:</span> https://&lt;project&gt;--&lt;branch&gt;.lab.convobox.in</div>
          </div>
          <p className="text-[11px] text-[#777777]">
            For custom domains, point an <code className="text-[#ededed]">A</code> record to <code className="text-[#ededed]">201.18.206.78</code>.
            Cert-Manager will issue a Let's Encrypt TLS certificate automatically upon DNS resolution.
          </p>
        </div>

        {/* GitHub Webhooks */}
        <div className="space-y-2 border-t border-[#1f1f1f] pt-4">
          <div className="flex items-center gap-2 font-semibold text-[#ededed]">
            <GitBranch size={14} className="text-emerald-400" />
            <span>GitHub Webhook Configuration</span>
          </div>
          <p className="leading-relaxed">
            In your GitHub repository, navigate to <strong>Settings → Webhooks → Add webhook</strong>:
          </p>
          <ul className="list-disc list-inside space-y-1 text-[#888888] pl-1 font-mono text-[11px]">
            <li>Payload URL: <code className="text-white">https://console.lab.convobox.in/api/webhooks/github</code></li>
            <li>Content type: <code className="text-white">application/json</code></li>
            <li>Secret: <em>(Copy from Project → Git tab)</em></li>
            <li>Events: Just the push event</li>
          </ul>
        </div>

        {/* CLI Cheatsheet */}
        <div className="space-y-2 border-t border-[#1f1f1f] pt-4">
          <div className="flex items-center gap-2 font-semibold text-[#ededed]">
            <Terminal size={14} className="text-amber-400" />
            <span>VPS Operations Cheat Sheet</span>
          </div>
          <div className="rounded-lg border border-[#222222] bg-[#050505] p-3 space-y-2 font-mono text-[11px] text-[#cccccc]">
            <div>
              <span className="text-[#555555]"># View Cloud Lab engine logs</span><br />
              <code className="text-purple-300">kubectl -n cloudlab logs deploy/cloudlab-engine -f</code>
            </div>
            <div>
              <span className="text-[#555555]"># Inspect project workloads</span><br />
              <code className="text-purple-300">kubectl -n lab-&lt;project&gt; get pods,ingress,certificate</code>
            </div>
            <div>
              <span className="text-[#555555]"># Restart workload rollout</span><br />
              <code className="text-purple-300">kubectl -n convobox-prod rollout restart deploy/&lt;workload&gt;</code>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
