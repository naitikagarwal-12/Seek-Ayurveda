import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Plus,
  X,
  UtensilsCrossed,
  AlertTriangle,
  Bookmark,
  LocateFixed,
  Clock,
  Sparkles,
} from 'lucide-react';
import { pantryApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import { CardSkeleton } from '../components/ui/Skeleton';
import { extractArray, formatDate, formatLabel, getFileValidationError } from '../utils/format';

const DOSHA_OPTIONS = ['Vata', 'Pitta', 'Kapha'];
const MEAL_OPTIONS = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
];

const getRecipeKey = (recipe) =>
  String(recipe?.recipe_key || recipe?.title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);

export default function AyushPantry() {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const fileRef = useRef(null);

  const [view, setView] = useState('recipes'); // recipes | bookmarks
  const [dosha, setDosha] = useState('Pitta');
  const [mealType, setMealType] = useState('lunch');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [locating, setLocating] = useState(false);

  const [ingredients, setIngredients] = useState([]);
  const [newIngredient, setNewIngredient] = useState('');
  const [detecting, setDetecting] = useState(false);
  const [loadingRecipes, setLoadingRecipes] = useState(false);

  const [weather, setWeather] = useState(null);
  const [ritucharyaTag, setRitucharyaTag] = useState(null);
  const [ritucharyaAdvice, setRitucharyaAdvice] = useState('');
  const [viruddhaWarnings, setViruddhaWarnings] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [aiRecipe, setAiRecipe] = useState(null);
  const [selectedRecipe, setSelectedRecipe] = useState(null);

  const [savedRecipes, setSavedRecipes] = useState([]);
  const [legacyBookmarks, setLegacyBookmarks] = useState([]);
  const [bookmarksLoading, setBookmarksLoading] = useState(false);
  const [bookmarksError, setBookmarksError] = useState(null);
  const [savingRecipeKey, setSavingRecipeKey] = useState(null);
  const [activeSavedTag, setActiveSavedTag] = useState('');

  // Sync defaults from user profile when available
  useEffect(() => {
    if (user?.dosha_profile?.primary) {
      setDosha(user.dosha_profile.primary);
    }
    const coords = user?.default_location?.coordinates;
    if (Array.isArray(coords) && coords.length === 2 && !lat && !lng) {
      setLng(String(coords[0]));
      setLat(String(coords[1]));
    }
  }, [user, lat, lng]);

  const loadBookmarks = useCallback(async () => {
    if (!isAuthenticated) {
      setSavedRecipes([]);
      setLegacyBookmarks([]);
      return;
    }
    setBookmarksLoading(true);
    setBookmarksError(null);
    try {
      const [savedRes, legacyRes] = await Promise.allSettled([
        pantryApi.savedRecipes(),
        pantryApi.bookmarks(),
      ]);
      if (savedRes.status === 'fulfilled') {
        setSavedRecipes(extractArray(savedRes.value.data, ['items', 'bookmarks', 'results']));
      }
      if (legacyRes.status === 'fulfilled') {
        setLegacyBookmarks(extractArray(legacyRes.value.data, ['bookmarks', 'items', 'results', 'logs']));
      }
      if (savedRes.status === 'rejected' && legacyRes.status === 'rejected') {
        setBookmarksError(savedRes.reason?.message || 'Unable to load saved recipes.');
      }
    } finally {
      setBookmarksLoading(false);
    }
  }, [isAuthenticated]);

  // Preload saved recipes on auth so bookmark icons reflect real saved state on cards
  useEffect(() => {
    if (isAuthenticated) {
      loadBookmarks();
    } else {
      setSavedRecipes([]);
      setLegacyBookmarks([]);
    }
  }, [isAuthenticated, loadBookmarks]);

  const findSavedEntry = useCallback(
    (recipe) => {
      const key = getRecipeKey(recipe);
      if (!key) return null;
      return savedRecipes.find((s) => getRecipeKey(s) === key) || null;
    },
    [savedRecipes]
  );

  const handleToggleRecipeBookmark = async (recipe, e) => {
    e?.stopPropagation();
    if (!isAuthenticated) {
      toast.warning('Sign in to bookmark your favourite recipes.');
      return;
    }
    const key = getRecipeKey(recipe);
    if (!key) return;

    const existing = findSavedEntry(recipe);
    setSavingRecipeKey(key);
    try {
      if (existing) {
        await pantryApi.deleteSavedRecipe(existing.id);
        setSavedRecipes((prev) => prev.filter((item) => item.id !== existing.id));
        toast.success('Removed recipe from bookmarks.');
      } else {
        const res = await pantryApi.saveRecipe({
          recipe_key: key,
          title: recipe.title,
          description: recipe.description || '',
          ayurvedic_benefits: recipe.ayurvedic_benefits || null,
          meal_type: recipe.meal_type || [mealType],
          dosha_tags: recipe.dosha_tags || recipe.dosha_suitability || [dosha],
          ritucharya_tags: recipe.ritucharya_tags || (ritucharyaTag ? [ritucharyaTag] : []),
          matched_ingredients: recipe.matched_ingredients || [],
          missing_ingredients: recipe.missing_ingredients || [],
          prep_time_mins: recipe.prep_time_mins ?? recipe.prep_minutes ?? null,
          steps: recipe.steps || [],
          source: recipe._isAI || recipe.source === 'ai_generated' ? 'ai_generated' : 'db_verified',
          dosha_used: dosha,
          ritucharya_tag: ritucharyaTag || null,
        });
        const created = res.data;
        if (created) {
          setSavedRecipes((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
        }
        toast.success('Recipe bookmarked to Saved Meals.');
      }
    } catch (err) {
      toast.error(err.message || 'Unable to update recipe bookmark.');
    } finally {
      setSavingRecipeKey(null);
    }
  };

  const handleRemoveLegacyLog = async (logId) => {
    if (!logId) return;
    try {
      await pantryApi.toggleBookmark(logId, false);
      setLegacyBookmarks((prev) => prev.filter((b) => (b.log_id || b._id) !== logId));
      toast.success('Removed from saved meals.');
    } catch (err) {
      toast.error(err.message || 'Unable to remove saved meal.');
    }
  };

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast.warning('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(4));
        setLng(pos.coords.longitude.toFixed(4));
        setLocating(false);
        toast.success('Coordinates updated for Ritucharya weather lookup.');
      },
      () => {
        setLocating(false);
        toast.error('Location permission denied. You can enter lat/lng manually.');
      },
      { timeout: 10000 }
    );
  };

  const handleFridgeUpload = async (file) => {
    if (!file) return;
    const err = getFileValidationError(file);
    if (err) {
      toast.warning(err);
      return;
    }
    setDetecting(true);
    try {
      const res = await pantryApi.detect(file);
      const detected =
        res.data?.detected_ingredients || res.data?.ingredients || extractArray(res.data);
      const clean = Array.from(new Set(detected.map((s) => String(s).trim()).filter(Boolean)));
      setIngredients((prev) => Array.from(new Set([...prev, ...clean])));
      toast.success(`Detected ${clean.length} fridge ingredients.`);
    } catch (err2) {
      toast.error(err2.message || 'Fridge detection failed.');
    } finally {
      setDetecting(false);
    }
  };

  const handleAddIngredient = (e) => {
    e?.preventDefault();
    const clean = newIngredient.trim();
    if (!clean) return;
    if (!ingredients.some((i) => i.toLowerCase() === clean.toLowerCase())) {
      setIngredients((prev) => [...prev, clean]);
    }
    setNewIngredient('');
  };

  const handleFindRecipes = async () => {
    if (ingredients.length === 0) {
      toast.warning('Add at least one ingredient or snap your fridge first.');
      return;
    }
    setLoadingRecipes(true);
    try {
      const payload = {
        ingredients,
        dosha,
        meal_type: mealType,
      };
      if (lat.trim() && lng.trim()) {
        payload.lat = Number(lat);
        payload.lng = Number(lng);
      }
      const res = await pantryApi.recipes(payload);
      const data = res.data || {};
      setWeather(data.weather || data.weather_snapshot || null);
      setRitucharyaTag(data.ritucharya_tag || null);
      setRitucharyaAdvice(data.ritucharya_advice || '');
      setViruddhaWarnings(data.viruddha_warnings || []);
      setRecipes(data.matched_recipes || data.recipes || []);
      setAiRecipe(data.ai_generated_recipe || null);
      toast.success('Seasonal recipes updated.');
    } catch (err) {
      toast.error(err.message || 'Unable to fetch recipes right now.');
    } finally {
      setLoadingRecipes(false);
    }
  };

  const allCards = [
    ...recipes.map((r) => ({ ...r, _isAI: r.source === 'ai_generated' || r.source === 'ai_reviewed' })),
    ...(aiRecipe && !recipes.some((r) => getRecipeKey(r) === getRecipeKey(aiRecipe))
      ? [{ ...aiRecipe, _isAI: true }]
      : []),
  ];

  const savedTags = Array.from(
    new Set(
      savedRecipes.flatMap((r) => [...(r.dosha_tags || []), ...(r.ritucharya_tags || [])])
    )
  );
  const visibleSavedRecipes = activeSavedTag
    ? savedRecipes.filter(
        (r) =>
          (r.dosha_tags || []).includes(activeSavedTag) ||
          (r.ritucharya_tags || []).includes(activeSavedTag)
      )
    : savedRecipes;
  const totalSavedCount = savedRecipes.length + legacyBookmarks.length;

  return (
    <div className="flex flex-col gap-6">
      {/* Unified Editorial Header */}
      <PageHeader
        eyebrow="02 / Ayush Pantry"
        title="Ayush Pantry"
        description="Ritucharya-matched nutrition and Viruddha Ahara compatibility auditing."
        actions={
          <div className="flex items-center gap-2.5 flex-wrap">
            {isAuthenticated && totalSavedCount > 0 && (
              <Badge tone="neutral" mono>
                {totalSavedCount} Saved
              </Badge>
            )}
            <div className="inline-flex p-1 rounded-full bg-surface-subtle border border-outline">
              <button
                type="button"
                onClick={() => setView('recipes')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-label-sm transition-all ${
                  view === 'recipes'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span>Recipe Match</span>
              </button>
              <button
                type="button"
                onClick={() => setView('bookmarks')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-label-sm transition-all ${
                  view === 'bookmarks'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Saved Recipes</span>
              </button>
            </div>
          </div>
        }
      />

      {view === 'bookmarks' ? (
        !isAuthenticated ? (
          <EmptyState
            icon={Bookmark}
            title="Sign in to view saved recipes"
            description="Bookmark your favourite Ayurvedic recipes to access their ingredients and steps anytime."
            action={
              <Link to="/login" className="btn-primary">
                Sign In / Register
              </Link>
            }
          />
        ) : bookmarksLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
          </div>
        ) : bookmarksError ? (
          <EmptyState
            icon={AlertTriangle}
            tone="risk"
            title="Unable to load saved recipes"
            description={bookmarksError}
            action={
              <button type="button" onClick={loadBookmarks} className="btn-secondary">
                Retry
              </button>
            }
          />
        ) : totalSavedCount === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="No bookmarked recipes yet"
            description="Click the Bookmark button on any matched recipe card to save your favourites here."
            action={
              <button type="button" onClick={() => setView('recipes')} className="btn-primary">
                Explore Recipes
              </button>
            }
          />
        ) : (
          <div className="flex flex-col gap-5">
            {savedTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveSavedTag('')}
                  className={`px-3 py-1 rounded-full font-mono text-mono-sm border transition-colors ${
                    !activeSavedTag
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-subtle text-on-surface-muted border-outline hover:text-on-surface'
                  }`}
                >
                  All
                </button>
                {savedTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveSavedTag(tag === activeSavedTag ? '' : tag)}
                    className={`px-3 py-1 rounded-full font-mono text-mono-sm border transition-colors ${
                      activeSavedTag === tag
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-subtle text-on-surface-muted border-outline hover:text-on-surface'
                    }`}
                  >
                    {formatLabel(tag)}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {visibleSavedRecipes.map((recipe) => {
                const key = getRecipeKey(recipe);
                return (
                  <article key={recipe.id} className="card-flat p-5 flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge tone={recipe.source === 'ai_generated' ? 'moderate' : 'safe'}>
                          {recipe.source === 'ai_generated' ? 'AI Custom' : 'Curated'}
                        </Badge>
                        {typeof recipe.prep_time_mins === 'number' && (
                          <Badge tone="neutral" mono>
                            {recipe.prep_time_mins}m
                          </Badge>
                        )}
                        <span className="font-mono text-[11px] text-on-surface-muted">
                          {formatDate(recipe.created_at)}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={savingRecipeKey === key}
                        onClick={(e) => handleToggleRecipeBookmark(recipe, e)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-outline text-label-sm font-label text-primary hover:text-risk hover:border-risk/40 transition-colors"
                      >
                        <Bookmark className="w-3.5 h-3.5 fill-current" />
                        <span>Remove</span>
                      </button>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <h2 className="font-headline text-headline-md text-on-surface">
                        {recipe.title}
                      </h2>
                      {(recipe.ayurvedic_benefits || recipe.description) && (
                        <p className="font-body text-body-sm text-on-surface-muted">
                          {recipe.ayurvedic_benefits || recipe.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(recipe.dosha_tags || []).map((d) => (
                        <Badge key={d} tone="neutral">
                          {d}
                        </Badge>
                      ))}
                      {(recipe.ritucharya_tags || []).map((tag) => (
                        <Badge key={tag} tone="neutral" mono>
                          {formatLabel(tag)}
                        </Badge>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedRecipe({ ...recipe, _isAI: recipe.source === 'ai_generated' })
                      }
                      className="btn-secondary w-full mt-auto"
                    >
                      View Ingredients &amp; Steps
                    </button>
                  </article>
                );
              })}

              {!activeSavedTag &&
                legacyBookmarks.map((item, idx) => {
                  const itemId = item.log_id || item._id;
                  const chipList = item.ingredients || [];
                  const season = item.ritucharya_tag;
                  return (
                    <article key={itemId || idx} className="card-flat p-5 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge tone="safe">{item.dosha_used || 'Saved Log'}</Badge>
                          {season && (
                            <Badge tone="neutral" mono>
                              {formatLabel(season)}
                            </Badge>
                          )}
                        </div>
                        {itemId && (
                          <button
                            type="button"
                            onClick={() => handleRemoveLegacyLog(itemId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-outline text-label-sm font-label text-on-surface-muted hover:text-risk hover:border-risk/40 transition-colors"
                          >
                            <Bookmark className="w-3.5 h-3.5 fill-current" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                      <h2 className="font-headline text-headline-md text-on-surface">
                        {item.top_recipe_title ||
                          item.ai_generated_recipe?.title ||
                          'Saved Pantry Log'}
                      </h2>
                      <div className="flex flex-wrap gap-1.5">
                        {chipList.map((ing) => (
                          <span
                            key={ing}
                            className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm text-on-surface-muted"
                          >
                            {ing}
                          </span>
                        ))}
                      </div>
                    </article>
                  );
                })}
            </div>
          </div>
        )
      ) : (
        <>
          {/* Ritucharya Weather & Dosha Control Bar */}
          <section className="card-flat p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              {weather ? (
                <>
                  <Badge tone="neutral" mono>
                    {[
                      weather.city || (lat && lng ? `${lat}, ${lng}` : null),
                      typeof weather.temperature_c === 'number' ? `${weather.temperature_c}°C` : null,
                      typeof weather.humidity_pct === 'number' ? `${weather.humidity_pct}% RH` : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </Badge>
                  {(ritucharyaTag || weather.ritucharya_tag) && (
                    <Badge tone="moderate">
                      Ritucharya: {formatLabel(ritucharyaTag || weather.ritucharya_tag)}
                    </Badge>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleUseLocation}
                  disabled={locating}
                  className="btn-secondary py-1.5 px-3 text-label-sm"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>{locating ? 'Locating...' : 'Use My Location for Weather'}</span>
                </button>
              )}
              {!weather && (
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 w-full sm:w-auto">
                  <input
                    type="number"
                    step="0.01"
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    placeholder="Lat (26.91)"
                    className="input-clinical px-2.5 py-1 text-mono-sm font-mono w-full sm:w-32"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    placeholder="Lng (75.78)"
                    className="input-clinical px-2.5 py-1 text-mono-sm font-mono w-full sm:w-32"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex p-1 rounded-full bg-surface-subtle border border-outline">
                {DOSHA_OPTIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDosha(d)}
                    className={`px-3 py-1 rounded-full font-label text-label-sm transition-all ${
                      dosha === d
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'text-on-surface-muted hover:text-on-surface'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
              <div className="inline-flex p-1 rounded-full bg-surface-subtle border border-outline">
                {MEAL_OPTIONS.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setMealType(m.value)}
                    className={`px-3 py-1 rounded-full font-label text-label-sm transition-all ${
                      mealType === m.value
                        ? 'bg-surface-card text-on-surface shadow-sm'
                        : 'text-on-surface-muted hover:text-on-surface'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Fridge Upload & Ingredient Chips */}
          <section className="card-flat p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    handleFridgeUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={detecting}
                  onClick={() => fileRef.current?.click()}
                  className="btn-secondary"
                >
                  <Camera className="w-4 h-4" />
                  <span>{detecting ? 'Detecting...' : 'Snap Fridge'}</span>
                </button>
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  {ingredients.length} {ingredients.length === 1 ? 'Ingredient' : 'Ingredients'}
                </span>
              </div>

              <button
                type="button"
                disabled={loadingRecipes || ingredients.length === 0}
                onClick={handleFindRecipes}
                className="btn-primary px-5 w-full sm:w-auto"
              >
                <Sparkles className="w-4 h-4" />
                <span>{loadingRecipes ? 'Matching Recipes...' : 'Find Ayurvedic Recipes'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 min-h-[42px] p-3 rounded-md bg-surface border border-outline">
              {ingredients.length === 0 ? (
                <span className="font-body text-body-sm text-on-surface-muted">
                  Snap a fridge photo or type ingredients below (e.g.,{' '}
                  <span className="font-mono text-mono-sm">moong dal</span>,{' '}
                  <span className="font-mono text-mono-sm">bottle gourd</span>,{' '}
                  <span className="font-mono text-mono-sm">ginger</span>).
                </span>
              ) : (
                ingredients.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded bg-surface-card border border-outline font-label text-label-md text-on-surface"
                  >
                    {item}
                    <button
                      type="button"
                      onClick={() => setIngredients((prev) => prev.filter((x) => x !== item))}
                      aria-label={`Remove ${item}`}
                      className="text-on-surface-muted hover:text-risk"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))
              )}
            </div>

            <form onSubmit={handleAddIngredient} className="flex items-center gap-2 w-full sm:max-w-md">
              <input
                type="text"
                value={newIngredient}
                onChange={(e) => setNewIngredient(e.target.value)}
                placeholder="Add pantry ingredient..."
                className="input-clinical px-3 py-1.5 text-body-sm flex-1 min-w-0"
              />
              <button type="submit" className="btn-secondary py-1.5 px-3 shrink-0">
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </section>

          {/* Viruddha Ahara Alert Banner */}
          {viruddhaWarnings.length > 0 && (
            <div
              role="alert"
              className="p-4 rounded-md bg-caution-tint text-caution flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0" />
              <div className="flex flex-col gap-1">
                <span className="font-title text-title-md">
                  Viruddha Ahara Alert: Incompatible Food Pairing
                </span>
                <ul className="font-body text-body-sm list-disc list-inside space-y-0.5">
                  {viruddhaWarnings.map((w, idx) => (
                    <li key={idx}>
                      {typeof w === 'string'
                        ? w
                        : w.reason || `${(w.pair || []).join(' + ')}: incompatible pairing`}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Ritucharya Season Advice */}
          {ritucharyaAdvice && (
            <section className="card-flat p-4 flex flex-col gap-0.5">
              {ritucharyaTag && (
                <span className="font-mono text-[11px] uppercase tracking-wider text-primary">
                  {formatLabel(ritucharyaTag)} Season Guidance
                </span>
              )}
              <p className="font-body text-body-sm text-on-surface-muted leading-relaxed">
                {ritucharyaAdvice}
              </p>
            </section>
          )}

          {/* Recipe Grid */}
          {loadingRecipes ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <CardSkeleton lines={4} />
              <CardSkeleton lines={4} />
            </div>
          ) : allCards.length > 0 ? (
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {allCards.map((recipe, idx) => {
                const prepTime = recipe.prep_time_mins ?? recipe.prep_minutes;
                const tags = recipe.dosha_tags || recipe.dosha_suitability || [];
                const missingList = recipe.missing_ingredients || [];
                const key = getRecipeKey(recipe);
                const saved = Boolean(findSavedEntry(recipe));
                return (
                  <article
                    key={recipe.id || recipe.slug || recipe._id || idx}
                    className="card-flat overflow-hidden flex flex-col hover:border-primary transition-colors"
                  >
                    {recipe.image_url && (
                      <img
                        src={recipe.image_url}
                        alt={recipe.title}
                        className="w-full h-48 object-cover border-b border-outline"
                      />
                    )}
                    <div className="p-5 flex flex-col gap-4">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {typeof recipe.priority_rank === 'number' && (
                            <Badge tone="neutral" mono>
                              #{recipe.priority_rank}
                            </Badge>
                          )}
                          <Badge tone={recipe._isAI ? 'moderate' : 'safe'}>
                            {recipe._isAI ? 'AI Custom' : 'Curated'}
                          </Badge>
                          {typeof prepTime === 'number' && (
                            <span className="inline-flex items-center gap-1 font-mono text-mono-sm text-on-surface-muted tabular-nums ml-1">
                              <Clock className="w-3.5 h-3.5" />
                              {prepTime}m
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={savingRecipeKey === key}
                          onClick={(e) => handleToggleRecipeBookmark(recipe, e)}
                          aria-label={saved ? 'Remove bookmark' : 'Bookmark recipe'}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-label text-label-sm transition-colors ${
                            saved
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-outline text-on-surface-muted hover:text-primary hover:border-primary'
                          }`}
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                          <span>{saved ? 'Saved' : 'Save'}</span>
                        </button>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <h2 className="font-headline text-headline-md text-on-surface">
                          {recipe.title}
                        </h2>
                        {(recipe.ayurvedic_benefits || recipe.description) && (
                          <p className="font-body text-body-sm text-on-surface-muted">
                            {recipe.ayurvedic_benefits || recipe.description}
                          </p>
                        )}
                      </div>

                      {(typeof recipe.priority_score === 'number' ||
                        typeof recipe.dosha_match_score === 'number') && (
                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-surface border border-outline font-mono text-[11px] tabular-nums">
                          <div className="flex flex-col">
                            <span className="text-on-surface-muted">Priority</span>
                            <span className="text-on-surface font-medium">
                              {Math.round(recipe.priority_score ?? 0)}
                            </span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-on-surface-muted">Dosha</span>
                            <span className="text-on-surface font-medium">
                              {Math.round(recipe.dosha_match_score ?? 0)}%
                            </span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-on-surface-muted">Health</span>
                            <span className="text-on-surface font-medium">
                              {Math.round(recipe.health_score ?? 0)}
                            </span>
                          </div>
                        </div>
                      )}

                      {missingList.length > 0 && (
                        <p className="font-body text-[12px] text-on-surface-muted">
                          <span className="font-label text-on-surface">Missing ({missingList.length}):</span>{' '}
                          {missingList.join(', ')}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-3 border-t border-outline">
                        {tags.map((d) => (
                          <Badge key={d} tone="neutral">
                            {d}
                          </Badge>
                        ))}
                        {(recipe.ritucharya_tags || []).map((tag) => (
                          <Badge key={tag} tone="neutral" mono>
                            {formatLabel(tag)}
                          </Badge>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedRecipe(recipe)}
                        className="btn-secondary w-full mt-1"
                      >
                        View Ingredients &amp; Steps
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          ) : (
            <EmptyState
              icon={UtensilsCrossed}
              title="No recipes matched yet"
              description="Add ingredients you have on hand (or snap a photo of your fridge), optionally set your location for weather-aware Ritucharya guidance, and click Find Ayurvedic Recipes."
            />
          )}
        </>
      )}

      {/* Recipe Detail Modal */}
      {selectedRecipe && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedRecipe.title}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setSelectedRecipe(null)}
        >
          <div
            className="w-full max-w-xl max-h-[90dvh] overflow-y-auto card-flat p-5 sm:p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-outline pb-4">
              <div className="flex flex-col gap-1">
                <Badge tone={selectedRecipe._isAI ? 'moderate' : 'safe'} className="self-start">
                  {selectedRecipe._isAI ? 'AI Reviewed' : 'seekAyurveda Curated'}
                </Badge>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {selectedRecipe.title}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={savingRecipeKey === getRecipeKey(selectedRecipe)}
                  onClick={(e) => handleToggleRecipeBookmark(selectedRecipe, e)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-label text-label-sm transition-colors ${
                    findSavedEntry(selectedRecipe)
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-outline text-on-surface-muted hover:text-primary hover:border-primary'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${findSavedEntry(selectedRecipe) ? 'fill-current' : ''}`}
                  />
                  <span>{findSavedEntry(selectedRecipe) ? 'Saved' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRecipe(null)}
                  aria-label="Close recipe"
                  className="p-1.5 rounded border border-outline text-on-surface-muted hover:text-on-surface"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {(selectedRecipe.ayurvedic_benefits || selectedRecipe.description) && (
              <p className="font-body text-body-sm text-on-surface-muted">
                {selectedRecipe.ayurvedic_benefits || selectedRecipe.description}
              </p>
            )}

            {selectedRecipe.ranking_reason && (
              <div className="px-3.5 py-2.5 rounded-lg bg-safe-tint text-safe font-body text-body-sm">
                <strong className="font-label">Why this ranks here:</strong>{' '}
                {selectedRecipe.ranking_reason}
              </div>
            )}

            {Array.isArray(selectedRecipe.ingredient_quantities) &&
            selectedRecipe.ingredient_quantities.length > 0 ? (
              <div className="flex flex-col gap-2">
                <h3 className="font-title text-title-md text-on-surface">Ingredients</h3>
                <ul className="divide-y divide-outline rounded-md border border-outline bg-surface">
                  {selectedRecipe.ingredient_quantities.map((iq, i) => (
                    <li
                      key={i}
                      className="px-3.5 py-2 flex items-center justify-between gap-3 text-body-sm"
                    >
                      <span className="text-on-surface">{formatLabel(iq.item)}</span>
                      <span className="font-mono text-mono-sm text-on-surface-muted text-right shrink-0">
                        {iq.quantity}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              (selectedRecipe.matched_ingredients?.length > 0 ||
                selectedRecipe.missing_ingredients?.length > 0) && (
                <div className="flex flex-col gap-3">
                  {selectedRecipe.matched_ingredients?.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <h3 className="font-title text-title-md text-on-surface">
                        Matched Ingredients ({selectedRecipe.matched_ingredients.length})
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedRecipe.matched_ingredients.map((item) => (
                          <Badge key={item} tone="safe">
                            {formatLabel(item)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {selectedRecipe.missing_ingredients?.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <h3 className="font-title text-title-md text-on-surface">
                        Missing Ingredients ({selectedRecipe.missing_ingredients.length})
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedRecipe.missing_ingredients.map((item) => (
                          <Badge key={item} tone="neutral">
                            {formatLabel(item)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

            {Array.isArray(selectedRecipe.steps) && selectedRecipe.steps.length > 0 && (
              <div className="flex flex-col gap-2">
                <h3 className="font-title text-title-md text-on-surface">Preparation</h3>
                <ol className="list-decimal list-inside space-y-2 font-body text-body-sm text-on-surface-muted">
                  {selectedRecipe.steps.map((step, i) => (
                    <li key={i} className="leading-relaxed">
                      <span className="text-on-surface">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}