import { useState, useEffect, useCallback } from 'react';
import { api, type ProjectDetail } from '../../api';
import { Button } from '../../components/ui/Button';
import { Tabs, type TabItem } from '../../components/ui/Tabs';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DeploymentsTab } from './DeploymentsTab';
import { EnvTab } from './EnvTab';
import { DomainsTab } from './DomainsTab';
import { GitTab } from './GitTab';
import { RuntimeTab } from './RuntimeTab';
import { GithubIcon } from '../../components/ui/GithubIcon';
import { useToast } from '../../context/ToastContext';
import {
  ArrowLeft,
  ExternalLink,
  Copy,
  Check,
  Rocket,
  Trash2,
  Layers,
  Key,
  Globe,
  GitBranch,
  Terminal,
} from 'lucide-react';

interface ProjectDetailPageProps {
  id: string;
  onBack: () => void;
  onOpenLogs: (deploymentId: number) => void;
}

type ProjectTab = 'deployments' | 'env' | 'domains' | 'git' | 'runtime';

export function ProjectDetailPage({ id, onBack, onOpenLogs }: ProjectDetailPageProps) {
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [activeTab, setActiveTab] = useState<ProjectTab>('deployments');
  const [deployBusy, setDeployBusy] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const toast = useToast();

  const loadProject = useCallback(async () => {
    try {
      const p = await api<ProjectDetail>(`/projects/${id}`);
      setProject(p);
    } catch (e: any) {
      toast.error('Failed to load project details', e.message);
    }
  }, [id, toast]);

  useEffect(() => {
    loadProject();
    const interval = setInterval(loadProject, 4000);
    return () => clearInterval(interval);
  }, [loadProject]);

  const handleDeploy = async (branch?: string) => {
    setDeployBusy(true);
    try {
      const res = await api<{ deploymentId: number }>(`/projects/${id}/deploy`, {
        method: 'POST',
        body: { branch },
      });
      toast.success('Deployment queued', `Build #${res.deploymentId} started`);
      await loadProject();
      onOpenLogs(res.deploymentId);
    } catch (e: any) {
      toast.error('Deployment failed to start', e.message);
    } finally {
      setDeployBusy(false);
    }
  };

  const handleDeleteProject = async () => {
    setDeleteBusy(true);
    try {
      await api(`/projects/${id}`, { method: 'DELETE' });
      toast.success('Project deleted', `Project ${id} and all resources destroyed`);
      setDeleteModalOpen(false);
      onBack();
    } catch (e: any) {
      toast.error('Failed to delete project', e.message);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleCopyUrl = () => {
    if (!project) return;
    navigator.clipboard.writeText(project.productionUrl);
    setCopiedUrl(true);
    toast.success('Production URL copied');
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  if (!project) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-4 w-20 bg-[#1f1f1f] rounded" />
        <div className="h-10 w-64 bg-[#1f1f1f] rounded" />
        <div className="h-40 bg-[#0c0c0c] border border-[#1f1f1f] rounded-xl" />
      </div>
    );
  }

  const tabs: TabItem<ProjectTab>[] = [
    { id: 'deployments', label: 'Deployments', count: project.deployments.length, icon: <Layers size={13} /> },
    { id: 'env', label: 'Environment', count: project.env.length, icon: <Key size={13} /> },
    { id: 'domains', label: 'Domains', count: project.domains.length + 1, icon: <Globe size={13} /> },
    { id: 'git', label: 'Git & Webhooks', icon: <GitBranch size={13} /> },
    { id: 'runtime', label: 'Runtime Logs', icon: <Terminal size={13} /> },
  ];

  const hasLiveDeployment = !!project.current;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Back button */}
      <div>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-[#888888] hover:text-[#ededed] transition-colors"
        >
          <ArrowLeft size={13} />
          <span>Projects</span>
        </button>
      </div>

      {/* Project Header Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1c1c1c] pb-6">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white">{project.id}</h1>
            <a
              href={`https://github.com/${project.repo}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#262626] bg-[#121212] px-2.5 py-0.5 text-xs text-[#888888] hover:text-white hover:border-[#383838] transition-colors"
            >
              <GithubIcon size={12} />
              <span>{project.repo}</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#888888]">
            <div className="flex items-center gap-1.5">
              <span>Production branch:</span>
              <code className="text-[#ededed] font-mono bg-[#141414] px-1.5 py-0.2 rounded border border-[#222222]">
                {project.prodBranch}
              </code>
            </div>

            {hasLiveDeployment && (
              <>
                <span className="text-[#444444]">·</span>
                <div className="flex items-center gap-1.5">
                  <a
                    href={project.productionUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-purple-300 hover:underline flex items-center gap-1"
                  >
                    {project.productionUrl.replace('https://', '')}
                    <ExternalLink size={11} />
                  </a>
                  <button
                    onClick={handleCopyUrl}
                    className="text-[#666666] hover:text-white p-0.5 rounded transition-colors"
                    title="Copy URL"
                  >
                    {copiedUrl ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex items-center gap-2.5">
          <Button
            variant="primary"
            size="sm"
            onClick={() => handleDeploy()}
            loading={deployBusy}
            icon={<Rocket size={13} />}
          >
            Deploy {project.prodBranch}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleteModalOpen(true)}
            icon={<Trash2 size={13} />}
            className="text-rose-400 hover:bg-rose-950/20 hover:text-rose-300"
          >
            Delete
          </Button>
        </div>
      </div>

      {/* Tabs Bar */}
      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* Active Tab Content */}
      <div className="pt-2">
        {activeTab === 'deployments' && (
          <DeploymentsTab
            project={project}
            onOpenLogs={onOpenLogs}
            onReload={loadProject}
          />
        )}
        {activeTab === 'env' && (
          <EnvTab project={project} onReload={loadProject} />
        )}
        {activeTab === 'domains' && (
          <DomainsTab project={project} onReload={loadProject} />
        )}
        {activeTab === 'git' && (
          <GitTab
            project={project}
            onReload={loadProject}
            onDeploy={handleDeploy}
          />
        )}
        {activeTab === 'runtime' && (
          <RuntimeTab project={project} />
        )}
      </div>

      {/* Delete Project Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteModalOpen}
        title={`Delete Project "${project.id}"`}
        message={`Are you sure you want to permanently delete "${project.id}"? This will terminate its Kubernetes namespace (lab-${project.id}), delete all deployments, release preview domains, and purge encrypted secrets.`}
        confirmText="Permanently Delete Project"
        variant="danger"
        loading={deleteBusy}
        onConfirm={handleDeleteProject}
        onClose={() => setDeleteModalOpen(false)}
      />
    </div>
  );
}
