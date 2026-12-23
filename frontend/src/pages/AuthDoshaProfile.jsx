import React, { useEffect, useState, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import gsap from 'gsap';
import {
  Plus,
  X,
  RefreshCw,
  LogOut,
  CheckCircle2,
  ShieldAlert,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authApi } from '../api/endpoints';
import { DOSHA_QUIZ_QUESTIONS } from '../data/doshaQuiz';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import { CardSkeleton } from '../components/ui/Skeleton';
import { formatDate } from '../utils/format';

const DIETARY_OPTIONS = [
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'eggetarian', label: 'Eggetarian' },
  { value: 'non_veg', label: 'Non-Veg' },
];

export default function AuthDoshaProfile({ defaultTab = null }) {
  const { user, isAuthenticated, loading, logout, refreshUser, doshaLabel } =
    useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = defaultTab || searchParams.get('tab') || (isAuthenticated ? 'profile' : 'auth');
  const [activeTab, setActiveTab] = useState(initialTab);

  // Sync default tab once auth finishes loading
  useEffect(() => {
    if (defaultTab) {
      setActiveTab(defaultTab);
      return;
    }
    const paramTab = searchParams.get('tab');
    if (paramTab) {
      setActiveTab(paramTab);
    } else if (!loading) {
      setActiveTab(isAuthenticated ? 'profile' : 'auth');
    }
  }, [defaultTab, isAuthenticated, loading, searchParams]);

  const switchTab = (tab) => {
    setActiveTab(tab);
    if (defaultTab === 'quiz' && tab !== 'quiz') {
      navigate(tab === 'profile' ? '/profile' : `/profile?tab=${tab}`);
      return;
    }
    setSearchParams(tab === 'profile' ? {} : { tab });
  };

  // Health profile editor states
  const [allergies, setAllergies] = useState([]);
  const [newAllergy, setNewAllergy] = useState('');
  const [conditions, setConditions] = useState([]);
  const [newCondition, setNewCondition] = useState('');
  const [diet, setDiet] = useState('vegetarian');
  const [isPregnant, setIsPregnant] = useState(false);
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Quiz states
  const [quizIndex, setQuizIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const quizCardRef = useRef(null);

  // Hydrate health editor from live user record
  useEffect(() => {
    if (!user) return;
    setAllergies(user.health_profile?.allergies || []);
    setConditions(user.health_profile?.conditions || []);
    setDiet(user.health_profile?.dietary_preference || 'vegetarian');
    setIsPregnant(Boolean(user.health_profile?.is_pregnant));
    setCity(user.default_location?.city || '');
    setStateName(user.default_location?.state || '');
  }, [user]);

  useEffect(() => {
    if (activeTab === 'quiz' && quizCardRef.current) {
      gsap.fromTo(
        quizCardRef.current,
        { opacity: 0.4, x: 14 },
        { opacity: 1, x: 0, duration: 0.24, ease: 'power2.out' }
      );
    }
  }, [quizIndex, activeTab]);

  const handleLogout = () => {
    logout();
    toast.info('You have been signed out.');
    switchTab('auth');
  };

  const handleAddTag = (list, setList, value, clearInput) => {
    const clean = value.trim();
    if (!clean) return;
    if (!list.some((item) => item.toLowerCase() === clean.toLowerCase())) {
      setList([...list, clean]);
    }
    clearInput('');
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await authApi.updateProfile({
        health_profile: {
          allergies,
          dietary_preference: diet,
          conditions,
          is_pregnant: isPregnant,
        },
        default_location: {
          ...(user?.default_location || {}),
          city: city.trim(),
          state: stateName.trim(),
        },
      });
      await refreshUser();
      toast.success('Health profile updated.');
    } catch (err) {
      toast.error(
        err.message || 'Unable to save profile updates on the server.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const currentQuestion = DOSHA_QUIZ_QUESTIONS[quizIndex];
  const answeredCount = Object.keys(answers).length;
  const quizPct = Math.round(((quizIndex + 1) / DOSHA_QUIZ_QUESTIONS.length) * 100);

  const handleQuizSubmit = async () => {
    if (!isAuthenticated) {
      toast.warning('Please sign in first to save your Dosha assessment.');
      switchTab('auth');
      return;
    }
    if (answeredCount < DOSHA_QUIZ_QUESTIONS.length) {
      toast.warning('Please answer all 10 questions before submitting.');
      return;
    }
    setSubmittingQuiz(true);
    try {
      const formattedAnswers = Object.entries(answers).map(([question_id, choice]) => ({
        question_id,
        choice: String(choice).toLowerCase(),
      }));
      const res = await authApi.submitDoshaQuiz({ answers: formattedAnswers });
      await refreshUser();
      const primary = res.data?.dosha_profile?.primary || res.data?.primary;
      toast.success(
        primary
          ? `Assessment complete! Your primary Dosha is ${primary}.`
          : 'Dosha assessment saved to your profile.'
      );
      switchTab('profile');
    } catch (err) {
      toast.error(err.message || 'Failed to submit Dosha quiz.');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const dp = user?.dosha_profile;
  const scores = dp?.scores || null;

  return (
    <div className="flex flex-col gap-8">
      {/* Unified Editorial Header + Pill Tab Switcher */}
      <PageHeader
        eyebrow="Prakriti & Health Profile"
        title={
          activeTab === 'auth'
            ? 'Account Access'
            : activeTab === 'quiz'
              ? 'Prakriti Assessment'
              : 'Prakriti & Health Profile'
        }
        description="Manage your Dosha constitution, dietary preferences, and clinical safety alerts."
        actions={
          <div
            role="tablist"
            aria-label="Account Views"
            className="inline-flex max-w-full overflow-x-auto no-scrollbar p-1 rounded-full bg-surface-subtle border border-outline gap-0.5"
          >
            {[
              { id: 'profile', label: 'Health Dashboard' },
              { id: 'quiz', label: 'Dosha Quiz' },
              { id: 'auth', label: isAuthenticated ? 'Account' : 'Login / Register' },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchTab(tab.id)}
                  className={`px-2.5 sm:px-3.5 py-1.5 rounded-full font-label text-[12px] sm:text-label-sm whitespace-nowrap transition-all ${
                    active
                      ? 'bg-surface-card text-on-surface shadow-sm'
                      : 'text-on-surface-muted hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        }
      />

      {/* TAB 1: HEALTH DASHBOARD */}
      {activeTab === 'profile' && (
        loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <CardSkeleton className="lg:col-span-5" lines={4} />
            <CardSkeleton className="lg:col-span-7" lines={6} />
          </div>
        ) : !isAuthenticated ? (
          <EmptyState
            icon={UserIcon}
            title="Sign in to view your Health Profile"
            description="Your Prakriti assessment, allergies, pregnancy safety mode, and scan history sync securely with your seekAyurveda account."
            action={
              <Link to="/login" className="btn-primary">
                Go to Login / Sign Up
              </Link>
            }
          />
        ) : (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Dosha Profile Card */}
            <article className="lg:col-span-5 card-flat p-6 flex flex-col gap-6">
              <header className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="font-label text-label-sm text-on-surface-muted">
                    Constitutional Prakriti
                  </span>
                  <h2 className="font-headline text-headline-md text-on-surface truncate">
                    {doshaLabel || 'Not yet assessed'}
                  </h2>
                </div>
                {dp?.assessed_at && (
                  <Badge tone="safe" mono>
                    {formatDate(dp.assessed_at)}
                  </Badge>
                )}
              </header>

              {scores ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-md bg-surface-subtle border border-outline flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-on-surface-muted">
                        Primary Dosha
                      </span>
                      <span className="font-title text-title-md text-on-surface">
                        {dp.primary}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-md bg-surface-subtle border border-outline flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-on-surface-muted">
                        Secondary Dosha
                      </span>
                      <span className="font-title text-title-md text-on-surface">
                        {dp.secondary || 'Single-dominant'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-4 pt-4 border-t border-outline">
                    {[
                      { key: 'pitta', label: 'Pitta (Fire & Water)', bar: 'bg-secondary' },
                      { key: 'vata', label: 'Vata (Air & Ether)', bar: 'bg-primary' },
                      { key: 'kapha', label: 'Kapha (Earth & Water)', bar: 'bg-safe' },
                    ].map((row) => {
                      const pct = Math.max(0, Math.min(100, Number(scores[row.key] ?? 0)));
                      return (
                        <div key={row.key} className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-label text-label-md text-on-surface">
                              {row.label}
                            </span>
                            <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                              {pct}%
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-sm bg-surface-subtle overflow-hidden">
                            <div
                              className={`h-full transition-all duration-500 ${row.bar}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-md bg-surface-subtle border border-outline text-body-sm text-on-surface-muted">
                  Complete the 10-question Prakriti assessment to calculate your deterministic Vata,
                  Pitta, and Kapha percentages.
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setQuizIndex(0);
                  switchTab('quiz');
                }}
                className="btn-secondary w-full text-primary"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{doshaLabel ? 'Retake Dosha Assessment' : 'Start Dosha Assessment'}</span>
              </button>
            </article>

            {/* Right: Health Profile Editor */}
            <article className="lg:col-span-7 card-flat p-6 flex flex-col gap-6">
              <header className="border-b border-outline pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3">
                <div>
                  <h2 className="font-title text-title-lg text-on-surface">
                    Health Profile Editor
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    Synced with Product Safety Scanner, Ayush Pantry, and AyurSaathi.
                  </p>
                </div>
                <span className="font-mono text-mono-sm text-on-surface-muted truncate sm:max-w-[200px]">
                  {user.email}
                </span>
              </header>

              <form className="flex flex-col gap-6" onSubmit={handleSaveProfile}>
                {/* Allergies */}
                <div className="flex flex-col gap-2">
                  <label className="font-label text-label-md text-on-surface">Allergies</label>
                  <div className="flex flex-wrap items-center gap-2">
                    {allergies.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded bg-surface-subtle border border-outline font-label text-label-md text-on-surface"
                      >
                        {item}
                        <button
                          type="button"
                          onClick={() => setAllergies(allergies.filter((a) => a !== item))}
                          aria-label={`Remove ${item}`}
                          className="text-on-surface-muted hover:text-on-surface"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                    <div className="flex items-center gap-1.5 w-full sm:w-auto">
                      <input
                        type="text"
                        value={newAllergy}
                        onChange={(e) => setNewAllergy(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTag(allergies, setAllergies, newAllergy, setNewAllergy);
                          }
                        }}
                        placeholder="e.g., peanuts, dairy"
                        className="input-clinical px-2.5 py-1 text-body-sm flex-1 min-w-0 sm:w-40"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleAddTag(allergies, setAllergies, newAllergy, setNewAllergy)
                        }
                        className="btn-secondary py-1 px-2.5 text-label-sm"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Dietary Preference */}
                <div className="flex flex-col gap-2">
                  <span className="font-label text-label-md text-on-surface">
                    Dietary Preference
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {DIETARY_OPTIONS.map((opt) => {
                      const active = diet === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setDiet(opt.value)}
                          className={`px-3 py-2 rounded-full font-label text-label-md border transition-colors ${
                            active
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-surface-card text-on-surface border-outline hover:bg-surface-subtle'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Conditions */}
                <div className="flex flex-col gap-2">
                  <label className="font-label text-label-md text-on-surface">
                    Health Conditions
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {conditions.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded bg-surface-subtle border border-outline font-label text-label-md text-on-surface"
                      >
                        {item}
                        <button
                          type="button"
                          onClick={() => setConditions(conditions.filter((c) => c !== item))}
                          aria-label={`Remove ${item}`}
                          className="text-on-surface-muted hover:text-on-surface"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                    <div className="flex items-center gap-1.5 w-full sm:w-auto">
                      <input
                        type="text"
                        value={newCondition}
                        onChange={(e) => setNewCondition(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTag(conditions, setConditions, newCondition, setNewCondition);
                          }
                        }}
                        placeholder="e.g., acidity, hypertension"
                        className="input-clinical px-2.5 py-1 text-body-sm flex-1 min-w-0 sm:w-44"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleAddTag(conditions, setConditions, newCondition, setNewCondition)
                        }
                        className="btn-secondary py-1 px-2.5 text-label-sm"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Pregnancy Mode & Location */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-outline">
                  <label className="flex items-center justify-between p-3.5 rounded-md bg-surface-subtle border border-outline cursor-pointer gap-3">
                    <div className="flex flex-col">
                      <span className="font-label text-label-md text-on-surface">
                        Pregnancy Safety Mode
                      </span>
                      <span className="font-body text-body-sm text-on-surface-muted">
                        Flags contraindicated herbs
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={isPregnant}
                      onChange={(e) => setIsPregnant(e.target.checked)}
                      className="w-5 h-5 rounded text-primary bg-surface-card border-outline focus:ring-primary"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-muted">City</span>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g., Jaipur"
                        className="input-clinical px-3 py-2 text-body-sm"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-muted">State</span>
                      <input
                        type="text"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        placeholder="e.g., Rajasthan"
                        className="input-clinical px-3 py-2 text-body-sm"
                      />
                    </label>
                  </div>
                </div>

                <footer className="flex items-center justify-end gap-3 pt-2">
                  <button type="submit" disabled={savingProfile} className="btn-primary px-5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{savingProfile ? 'Saving...' : 'Save Health Profile'}</span>
                  </button>
                </footer>
              </form>
            </article>
          </section>
        )
      )}

      {/* TAB 2: DOSHA ASSESSMENT QUIZ */}
      {activeTab === 'quiz' && (
        <section className="max-w-2xl mx-auto w-full flex flex-col gap-4">
          {!isAuthenticated && (
            <div
              role="alert"
              className="p-3.5 rounded-md bg-moderate-tint text-moderate flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-body-sm">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Sign in to save your Dosha results to your profile.</span>
              </div>
              <Link
                to="/login"
                className="font-label text-label-sm underline whitespace-nowrap"
              >
                Sign In
              </Link>
            </div>
          )}

          <article ref={quizCardRef} className="card-flat p-6 sm:p-8 flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-mono-sm text-primary">
                  {currentQuestion.domain.toUpperCase()} • STEP{' '}
                  {String(quizIndex + 1).padStart(2, '0')} / {DOSHA_QUIZ_QUESTIONS.length}
                </span>
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  {quizPct}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-sm bg-surface-subtle overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${quizPct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <h2 className="font-headline text-headline-md text-on-surface">
                {currentQuestion.question}
              </h2>
              <p className="font-body text-body-sm text-on-surface-muted">
                {currentQuestion.subtitle}
              </p>
            </div>

            <div className="flex flex-col gap-3">
              {currentQuestion.options.map((opt) => {
                const selected = answers[currentQuestion.id] === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => ({ ...prev, [currentQuestion.id]: opt.value }))
                    }
                    className={`text-left p-4 rounded-xl border flex items-start gap-3 transition-all ${
                      selected
                        ? 'bg-surface-subtle border-primary shadow-sm'
                        : 'bg-surface border-outline hover:border-primary/60'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 mt-0.5 rounded-full shrink-0 ${
                        selected
                          ? 'border-4 border-primary bg-surface-card'
                          : 'border border-outline'
                      }`}
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-label-lg text-on-surface">{opt.label}</span>
                      <span className="font-body text-body-sm text-on-surface-muted">
                        {opt.note}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-outline">
              <button
                type="button"
                disabled={quizIndex === 0}
                onClick={() => setQuizIndex((i) => Math.max(0, i - 1))}
                className="btn-secondary"
              >
                Previous
              </button>

              {quizIndex < DOSHA_QUIZ_QUESTIONS.length - 1 ? (
                <button
                  type="button"
                  disabled={!answers[currentQuestion.id]}
                  onClick={() =>
                    setQuizIndex((i) => Math.min(DOSHA_QUIZ_QUESTIONS.length - 1, i + 1))
                  }
                  className="btn-primary px-5"
                >
                  Next Question
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submittingQuiz || answeredCount < DOSHA_QUIZ_QUESTIONS.length}
                  onClick={handleQuizSubmit}
                  className="btn-primary px-5"
                >
                  {submittingQuiz ? 'Calculating...' : 'Submit Assessment'}
                </button>
              )}
            </div>
          </article>
        </section>
      )}

      {/* TAB 3: SPLIT-SCREEN LOGIN / REGISTER OR ACCOUNT OVERVIEW */}
      {activeTab === 'auth' && (
        isAuthenticated ? (
          <article className="card-flat p-6 sm:p-8 max-w-xl flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="font-mono text-mono-sm text-safe">ACTIVE SESSION</span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {user.full_name}
                </h2>
                <p className="font-mono text-mono-sm text-on-surface-muted">{user.email}</p>
              </div>
              <Badge tone="neutral">{user.role || 'user'}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-outline">
              <button type="button" onClick={() => switchTab('profile')} className="btn-primary">
                Open Health Dashboard
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="btn-secondary text-risk hover:border-risk"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </article>
        ) : (
          <EmptyState
            icon={UserIcon}
            title="Sign in or create your account"
            description="Continue on our dedicated split-screen Sign In page with email/password or Google OAuth."
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link to="/login" className="btn-primary px-6">
                  Sign In
                </Link>
                <Link to="/signup" className="btn-secondary px-6">
                  Create Account
                </Link>
              </div>
            }
          />
        )
      )}
    </div>
  );
}
