import { BriefcaseBusiness, ExternalLink, Eye, FileSearch, FileText, Mail, Play, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { AIStatus, JobDescription, ResumeScreenResult } from '../types';
import { Badge, Button, Card, EmptyState, ErrorMessage, Loading, PageHeading } from '../components/ui';

const MAX_RESUMES = 20;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;

interface ScreenResults {
  job_id: string;
  job_title: string;
  results: ResumeScreenResult[];
}

function fileSize(size: number) {
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function ResumeCopy({ file }: { file: File }) {
  const [source, setSource] = useState('');
  const isPdf = file.name.toLowerCase().endsWith('.pdf');

  useEffect(() => {
    let objectUrl = '';
    let mounted = true;
    if (isPdf) {
      objectUrl = URL.createObjectURL(file);
      setSource(objectUrl);
    } else {
      void file.text().then(value => { if (mounted) setSource(value); });
    }
    return () => {
      mounted = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file, isPdf]);

  return isPdf
    ? <iframe className="resume-copy-frame" src={source} title={`Resume copy: ${file.name}`} />
    : <pre className="resume-copy-text">{source || 'Loading resume...'}</pre>;
}

function CandidateDetails({ candidate, file, result }: { candidate: ResumeScreenResult['candidate']; file?: File; result: ResumeScreenResult }) {
  return <div className="candidate-private-details">
    <div className="candidate-contact-grid">
      <div><span>Name</span><strong>{candidate.name || 'Not found in resume'}</strong></div>
      <div><span>Email</span>{candidate.email ? <a href={`mailto:${candidate.email}`}>{candidate.email}</a> : <strong>Not found</strong>}</div>
      <div><span>Address</span><strong>{candidate.address || 'Not found in resume'}</strong></div>
      <div><span>Phone</span>{candidate.phone ? <a href={`tel:${candidate.phone}`}>{candidate.phone}</a> : <strong>Not found</strong>}</div>
      <div><span>LinkedIn</span>{candidate.linkedin ? <a href={candidate.linkedin} target="_blank" rel="noreferrer">Open profile <ExternalLink size={12} /></a> : <strong>Not found</strong>}</div>
      <div><span>GitHub</span>{candidate.github ? <a href={candidate.github} target="_blank" rel="noreferrer">Open profile <ExternalLink size={12} /></a> : <strong>Not found</strong>}</div>
    </div>
    <div className="candidate-private-section"><strong>Requirement evidence</strong><div className="requirement-list">{result.requirements.map((row, index) => <div className="requirement-row" key={`${row.requirement}-${index}`}><span className={`requirement-mark ${row.supported ? 'matched' : ''}`}>{row.supported ? '✓' : '–'}</span><div><strong>{row.requirement}</strong>{row.evidence && <p>“{row.evidence}”</p>}</div><Badge tone={row.supported ? 'green' : 'neutral'}>{row.supported ? 'Supported' : 'Not found'}</Badge></div>)}</div></div>
    {file && <details className="resume-copy-details"><summary><FileText size={15} /> View uploaded resume copy</summary><ResumeCopy file={file} /></details>}
  </div>;
}

export default function ResumeScreening() {
  const { user } = useAuth();
  const [status, setStatus] = useState<AIStatus | null>(null);
  const [jobs, setJobs] = useState<JobDescription[]>([]);
  const [jobId, setJobId] = useState('');
  const [resumes, setResumes] = useState<File[]>([]);
  const [result, setResult] = useState<ScreenResults | null>(null);
  const [expandedCandidate, setExpandedCandidate] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [sendingCandidate, setSendingCandidate] = useState<number | null>(null);
  const [sentCandidates, setSentCandidates] = useState<Set<number>>(() => new Set());
  const [error, setError] = useState('');
  const isHrAdmin = user?.role === 'hr_admin';
  const totalBytes = resumes.reduce((sum, file) => sum + file.size, 0);
  const ready = Boolean(status?.provider_configured && isHrAdmin && jobId && resumes.length > 0 && resumes.length <= MAX_RESUMES && totalBytes <= MAX_TOTAL_BYTES);
  const selectedJob = jobs.find(job => job.id === jobId);

  useEffect(() => {
    Promise.all([api.aiStatus(), api.jobDescriptions()])
      .then(([aiStatus, availableJobs]) => {
        setStatus(aiStatus);
        setJobs(availableJobs);
        if (availableJobs.length) setJobId(availableJobs[0].id);
      })
      .catch(e => setError(e.message));
  }, []);

  function chooseResumes(files: File[]) {
    setResumes(files);
    setResult(null);
    setExpandedCandidate(null);
    setSentCandidates(new Set());
    setError(files.length > MAX_RESUMES ? `Select no more than ${MAX_RESUMES} resumes at a time.` : '');
  }

  async function screen() {
    if (!jobId || !resumes.length) {
      setError('Choose an open role and at least one resume first.');
      return;
    }
    if (resumes.length > MAX_RESUMES) {
      setError(`Select no more than ${MAX_RESUMES} resumes at a time.`);
      return;
    }
    if (totalBytes > MAX_TOTAL_BYTES) {
      setError('The selected files exceed the 50 MB total upload limit.');
      return;
    }
    setBusy(true);
    setError('');
    setExpandedCandidate(null);
    setSentCandidates(new Set());
    try {
      setResult(await api.screenResumes(jobId, resumes));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Screening failed.');
    } finally {
      setBusy(false);
    }
  }

  function changeJob(value: string) {
    setJobId(value);
    setResult(null);
    setExpandedCandidate(null);
    setSentCandidates(new Set());
    setError('');
  }

  async function sendSelectionEmail(candidate: ResumeScreenResult, candidateIndex: number) {
    if (!candidate.qualifies || !candidate.candidate.email || !status?.smtp_configured) return;
    setSendingCandidate(candidateIndex);
    setError('');
    try {
      await api.sendResumeSelectionEmail({
        candidate_name: candidate.candidate.name || 'there',
        candidate_email: candidate.candidate.email,
        job_title: selectedJob?.title ?? result?.job_title ?? 'the role',
        ats_score: candidate.ats_score,
      });
      setSentCandidates(previous => new Set(previous).add(candidateIndex));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the selection email.');
    } finally {
      setSendingCandidate(null);
    }
  }

  return <>
    <PageHeading
      eyebrow="TALENT OPERATIONS"
      title="Resume screening"
      subtitle="Choose an open role, upload resumes, and compare each candidate against that role’s requirements."
      action={<Button disabled={!ready || busy} onClick={() => void screen()}><Play size={16} /> {busy ? 'Screening...' : 'Run screening'}</Button>}
    />
    {error && <ErrorMessage message={error} />}

    {!status?.provider_configured && status && <div className="setup-banner">
      <span className="setup-icon"><BriefcaseBusiness size={19} /></span>
      <div><strong>AI provider setup is needed</strong><p>Configure an LLM provider key in <code>.env</code> before running a screen.</p></div>
      <span className="setup-state">SETUP NEEDED</span>
    </div>}
    {!isHrAdmin && <div className="setup-banner">
      <span className="setup-icon"><ShieldCheck size={19} /></span>
      <div><strong>HR admin access required</strong><p>Only an HR admin can submit candidate resumes for screening.</p></div>
      <span className="setup-state">HR ADMIN</span>
    </div>}
    {status && !status.smtp_configured && isHrAdmin && <div className="setup-banner">
      <span className="setup-icon"><Mail size={19} /></span>
      <div><strong>Candidate email setup is needed</strong><p>Add your SMTP host, port, username, password, and sender address to <code>.env</code>, then restart the backend.</p></div>
      <span className="setup-state">SMTP NEEDED</span>
    </div>}

    <Card className="screening-upload-card">
      <div className="screening-upload-heading"><div><span className="upload-icon"><BriefcaseBusiness size={17} /></span><div><strong>Open role and resumes</strong><p>Screen up to {MAX_RESUMES} candidate resumes against one saved job description.</p></div></div></div>
      <div className="screening-upload-grid">
        <label className="screening-file-picker">
          <span>Open role</span>
          <select className="screening-job-select" value={jobId} onChange={event => changeJob(event.target.value)} disabled={!jobs.length}>
            {!jobs.length && <option value="">No job descriptions found</option>}
            {jobs.map(job => <option key={job.id} value={job.id}>{job.title}</option>)}
          </select>
          <small>{selectedJob ? `Screening against ${selectedJob.title}` : 'Add a PDF, TXT, or Markdown job description to data/job_description.'}</small>
        </label>
        <label className="screening-file-picker">
          <span>Candidate resumes <em>{resumes.length}/{MAX_RESUMES}</em></span>
          <input type="file" accept=".pdf,.txt,application/pdf,text/plain" multiple onChange={event => chooseResumes(Array.from(event.target.files ?? []))} />
          <small>{resumes.length ? `${resumes.length} file${resumes.length === 1 ? '' : 's'} selected` : 'Choose PDF or TXT files'}</small>
        </label>
      </div>
      {resumes.length > 0 && <ul className="screening-file-list">{resumes.map((file, index) => <li key={`${file.name}-${index}`}><span>{file.name}</span><small>{fileSize(file.size)}</small></li>)}</ul>}
      <p className="screening-privacy-note">ATS combines a 70% LLM role-fit score with 30% keyword coverage. Results show scores first; HR can open candidate details at 70% or higher. Resume files stay in this screening session and are not stored by HRMS.</p>
      {totalBytes > MAX_TOTAL_BYTES && <p className="screening-size-error">Selected files total more than 50 MB.</p>}
    </Card>

    {!jobs.length && !error && <div className="setup-banner"><span className="setup-icon"><FileText size={19} /></span><div><strong>No saved job descriptions</strong><p>Add role description files to <code>data/job_description</code>. New files appear after the backend restarts or rebuilds.</p></div></div>}

    <div className="screening-principles">
      <Card><span className="principle-icon"><FileSearch size={18} /></span><strong>Role specific</strong><p>Every resume is compared with the selected open role’s requirements.</p></Card>
      <Card><span className="principle-icon principle-green"><ShieldCheck size={18} /></span><strong>Private by default</strong><p>Candidate contact details and resume copy stay hidden until HR opens a qualifying result.</p></Card>
    </div>

    {busy ? <Card className="screening-loading"><Loading label="Reading resumes and checking role requirements..." /></Card> : result ? <Card className="table-card results-card">
      <div className="table-toolbar"><div className="table-title"><span className="toolbar-icon"><FileSearch size={17} /></span><div><strong>{selectedJob?.title ?? result.job_title} screening results</strong><span>{result.results.length} resumes reviewed</span></div></div></div>
      {result.results.length ? result.results.map((candidate, candidateIndex) => {
        const isExpanded = expandedCandidate === candidateIndex;
        const candidateFile = resumes[candidate.resume_index];
        return <div className="candidate-result" key={`${candidate.resume_index}-${candidateIndex}`}>
          <div className="candidate-heading"><div className="candidate-file"><span className="file-icon">CANDIDATE</span><div><strong>Candidate {candidateIndex + 1}</strong></div></div><div className="candidate-score-actions"><div className="candidate-ats-score"><strong>{candidate.ats_score}%</strong><span>ATS score</span></div>{candidate.qualifies && <>
            <Button variant="secondary" onClick={() => setExpandedCandidate(isExpanded ? null : candidateIndex)}><Eye size={15} /> {isExpanded ? 'Hide candidate data' : 'Capture candidate data'}</Button>
            {candidate.candidate.email ? <Button variant="secondary" disabled={!status?.smtp_configured || sendingCandidate !== null || sentCandidates.has(candidateIndex)} onClick={() => void sendSelectionEmail(candidate, candidateIndex)}><Mail size={15} /> {sentCandidates.has(candidateIndex) ? 'Email sent' : sendingCandidate === candidateIndex ? 'Sending...' : 'Send selection email'}</Button> : <span className="candidate-email-missing">No candidate email found</span>}
          </>}</div></div>
          {isExpanded && <CandidateDetails candidate={candidate.candidate} file={candidateFile} result={candidate} />}
        </div>;
      }) : <EmptyState title="No results returned" detail="Check the selected role and resume files, then try again." />}
    </Card> : <Card className="results-placeholder"><div className="placeholder-icon"><FileSearch size={23} /></div><h2>Screening results will appear here</h2><p>Select an open role and resumes, then run screening to review ATS scores.</p></Card>}
  </>;
}
