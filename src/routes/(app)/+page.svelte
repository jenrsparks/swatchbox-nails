<script lang="ts">
  import TagPicker from '$lib/components/TagPicker.svelte';
  import FilterMenu from '$lib/components/FilterMenu.svelte';
  import StarRating from '$lib/components/StarRating.svelte';
  import ConfirmAction from '$lib/components/ConfirmAction.svelte';
  import TaxonomyTag from '$lib/components/TaxonomyTag.svelte';
  import { getContext, onDestroy, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import type { PageProps } from './$types';

  const openAdminPrompt = getContext<() => void>('openAdminPrompt');
  let { data, form }: PageProps = $props();
  const selected = $derived(data.inventory.find((polish) => Number(polish.id) === data.selected));
  const cats = ['color', 'finish', 'effect'] as const;

  let formName = $state('');
  let formBrandId = $state('');
  let newBrandName = $state('');
  let activePhotoId = $state<number | null>(null);
  let filterForm = $state<HTMLFormElement>();
  let filterTimer: ReturnType<typeof setTimeout>;
  let filterError = $state('');

  onDestroy(() => clearTimeout(filterTimer));

  async function applyFilters() {
    clearTimeout(filterTimer);
    await tick();
    if (!filterForm) {
      filterError = 'Could not update filters. Please try again.';
      return;
    }
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(filterForm)) {
      if (typeof value === 'string') params.append(key, value);
    }
    try {
      await goto(`/?${params}`, { keepFocus: true, noScroll: true, replaceState: true });
      filterError = '';
    } catch {
      filterError = 'Could not update filters. Please try again.';
    }
  }

  function searchChanged() {
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => {
      void applyFilters();
    }, 250);
  }

  const editingPolish = $derived(
    data.screen === 'form'
      ? data.inventory.find((polish) => Number(polish.id) === data.selected)
      : undefined
  );
  const possibleDuplicate = $derived(
    Boolean(formName.trim()) &&
      data.inventory.some(
        (polish) =>
          Number(polish.id) !== Number(editingPolish?.id ?? 0) &&
          Number(polish.brandId) === Number(formBrandId) &&
          String(polish.name).toLocaleLowerCase() === formName.trim().toLocaleLowerCase()
      )
  );
  const activePhoto = $derived(
    selected?.photos.find((photo) => photo.id === activePhotoId) ??
      selected?.photos.find((photo) => photo.cover) ??
      selected?.photos[0]
  );

  function ratingColor(username: string, active: boolean): string {
    if (!active) return '#6b7280';
    if (username.toLocaleLowerCase() === 'mike') return '#2a6f7f';
    if (username.toLocaleLowerCase() === 'jen') return '#b56576';
    return '#6b7280';
  }

  function isLastActiveAdmin(account: { role: string; active: boolean }): boolean {
    return (
      account.role === 'admin' &&
      account.active &&
      data.accounts.filter((candidate) => candidate.role === 'admin' && candidate.active).length <= 1
    );
  }

  const filterMenus = $derived([
    { category: 'brand', label: 'Brand', items: data.taxonomy.brands.map((item) => item.name), selected: data.filters.brands },
    { category: 'type', label: 'Type', items: data.taxonomy.types.map((item) => item.name), selected: data.filters.types },
    { category: 'color', label: 'Color', items: data.taxonomy.tags.filter((tag) => tag.category === 'color').map((item) => item.name), selected: data.filters.colors },
    { category: 'finish', label: 'Finish', items: data.taxonomy.tags.filter((tag) => tag.category === 'finish').map((item) => item.name), selected: data.filters.finishes },
    { category: 'effect', label: 'Effect', items: data.taxonomy.tags.filter((tag) => tag.category === 'effect').map((item) => item.name), selected: data.filters.effects }
  ]);

  $effect(() => {
    if (data.screen === 'form') {
      formName = String(editingPolish?.name ?? '');
      formBrandId = String(editingPolish?.brandId ?? data.taxonomy.brands[0]?.id ?? '');
    }
  });
</script>

<svelte:head>
  <title>{data.screen === 'inventory' ? 'Shared Inventory' : data.screen} · Swatchbox</title>
</svelte:head>

{#if form?.message}<p class="banner danger" role="alert">{form.message}</p>{/if}

{#if data.screen === 'inventory'}
  <section class="page-heading">
    <div>
      <h1>Shared Inventory</h1>
      <p class="muted">
        <span class="mono">{data.inventory.length} / {data.totalPolishes}</span> polishes · Showing {data.user.username}’s rating
      </p>
    </div>
    <form id="inventory-filter-form" method="GET" bind:this={filterForm} class="inline-form" onsubmit={(event) => { event.preventDefault(); void applyFilters(); }}>
      <input type="hidden" name="screen" value="inventory" />
      <select name="sort" aria-label="Sort inventory" onchange={applyFilters}>
        <option value="name" selected={data.filters.sort === 'name'}>Name A–Z</option>
        <option value="brand" selected={data.filters.sort === 'brand'}>Brand A–Z</option>
        <option value="date" selected={data.filters.sort === 'date'}>Date Added (Newest)</option>
        <option value="myrating_desc" selected={data.filters.sort === 'myrating_desc'}>My Rating (High → Low)</option>
        <option value="myrating_asc" selected={data.filters.sort === 'myrating_asc'}>My Rating (Low → High)</option>
      </select>
      <button class="button" type="submit">Apply</button>
      <a class="button" href="/">Reset</a>
    </form>
  </section>

  {#if filterError}<p class="banner danger" role="alert">{filterError}</p>{/if}

  <div class="panel canvas-controls">
    <input
      class="sidebar-search"
      style="flex: 1 1 220px;"
      type="search"
      name="q"
      form="inventory-filter-form"
      value={data.filters.search}
      placeholder="Search name, brand, notes, #ID, collection ID"
      aria-label="Search inventory"
      oninput={searchChanged}
    />
    <div class="inline-form">
      {#each filterMenus as filter}
        <FilterMenu {...filter} formId="inventory-filter-form" onChange={applyFilters} />
      {/each}
    </div>
  </div>

  {#if data.inventory.length}
    <div class="tile-grid">
      {#each data.inventory as polish}
        <article class="polish-tile">
          <a class="swatch-box" href={`/?screen=detail&id=${polish.id}`} aria-label={`View ${polish.name}`}>
            {#if polish.photos[0]}
              <img src={polish.photos.find((photo) => photo.cover)?.url ?? polish.photos[0].url} alt={`${polish.name} swatch`} />
            {:else}
              <span>No Photo</span>
            {/if}
            {#if polish.photos.length}<span class="photo-count">{polish.photos.length}</span>{/if}
          </a>
          <div class="tile-body">
            <a class="tile-title" title={polish.name} href={`/?screen=detail&id=${polish.id}`}>{polish.name}</a>
            <div class="tile-brand">{polish.brand}</div>
            <div class="tile-meta">
              <span class="preset-tonal badge">{polish.type}</span>
              {#if polish.collectionId}<span class="preset-tonal badge mono">#{polish.collectionId}</span>{/if}
            </div>
            <StarRating polishId={polish.id} value={polish.myRating} label={`Your rating for ${polish.name}`} />
          </div>
        </article>
      {/each}
    </div>
  {:else}
    <div class="panel empty">
      <strong>No matching polishes.</strong>
      <p class="muted">Try changing your search or filters.</p>
      <a class="button" href="/">Reset filters</a>
    </div>
  {/if}

{:else if data.screen === 'form'}
  <section class="form-page">
    <h1>{editingPolish ? `Edit Polish #${editingPolish.id}` : 'Add Polish'}</h1>
    {#if possibleDuplicate}<p class="banner warning"><strong>Possible duplicate</strong> — a polish with this brand and name already exists. You may still save.</p>{/if}
    <form method="POST" action="/?/savePolish" class="panel form-stack">
      {#if editingPolish}<input type="hidden" name="id" value={editingPolish.id} />{/if}
      <div class="form-grid">
        <label>Brand * <select required name="brandId" bind:value={formBrandId}>
          {#each data.taxonomy.brands as brand}<option value={String(brand.id)}>{brand.name}</option>{/each}
        </select></label>
        <label>Product Type * <select required name="typeId" value={editingPolish?.typeId ?? data.taxonomy.types[0]?.id ?? ''}>
          {#each data.taxonomy.types as type}<option value={type.id}>{type.name}</option>{/each}
        </select></label>
        <label>Polish Name * <input required name="name" bind:value={formName} maxlength="200" /></label>
        <label>Collection ID <input name="collectionId" value={editingPolish?.collectionId ?? ''} maxlength="100" /></label>
      </div>
      {#each cats as category}
        <fieldset><legend>{category[0].toUpperCase() + category.slice(1)} tags</legend>
          <TagPicker
            {category}
            options={data.taxonomy.tags.filter((tag) => tag.category === category).map((tag) => tag.name)}
            selected={editingPolish?.tags[category] ?? []}
          />
        </fieldset>
      {/each}
      <label>Shared Notes <textarea name="notes" rows="4">{editingPolish?.notes ?? ''}</textarea></label>
      <div class="button-row">
        <a class="button" href={editingPolish ? `/?screen=detail&id=${editingPolish.id}` : '/'}>Cancel</a>
        <button class="button primary" type="submit">{editingPolish ? 'Save Changes' : 'Save Polish'}</button>
      </div>
    </form>
  </section>

{:else if data.screen === 'detail' && selected}
  <a class="button back" href="/">← Back to Inventory</a>
  <section class="detail-grid">
    <div class="panel">
      <h2>Photos ({selected.photos.length})</h2>
      {#if selected.photos.length}
        {#if activePhoto}
          <img class="detail-photo" src={activePhoto.url} alt={activePhoto.label || selected.name} />
          <p class="photo-caption">{activePhoto.label || 'Photo'} {activePhoto.cover ? '(COVER)' : ''}</p>
        {/if}
        <div class="photo-strip">
          {#each selected.photos as photo}
            <button
              class={activePhoto?.id === photo.id ? 'photo-thumbnail active' : 'photo-thumbnail'}
              type="button"
              aria-label={`Show ${photo.label || 'photo'}${photo.cover ? ' (cover)' : ''}`}
              aria-pressed={activePhoto?.id === photo.id}
              onclick={() => (activePhotoId = photo.id)}
            >
              <img src={photo.url} alt="" />
            </button>
          {/each}
        </div>
        {#if activePhoto}
          <div class="button-row">
            {#if !activePhoto.cover}
              <form method="POST" action="/?/setCover">
                <input type="hidden" name="photoId" value={activePhoto.id} />
                <button class="btn-sm" type="submit">Set as Cover</button>
              </form>
            {/if}
            <ConfirmAction
              action="/?/removePhoto"
              fields={{ photoId: activePhoto.id }}
              label="Remove Photo"
              title="Remove photo?"
              description="This permanently removes the selected photo."
              confirmLabel="Remove Photo"
            />
          </div>
        {/if}
      {:else}
        <div class="photo-empty">No photos yet</div>
      {/if}
      <form method="POST" action="/?/uploadPhoto" enctype="multipart/form-data" class="upload-form">
        <input type="hidden" name="polishId" value={selected.id} />
        <label>Add Photo <input type="file" name="image" accept="image/*,.heic,.heif" required /></label>
        <p class="muted">Maximum 25 MB. Images are resized to 2,048 px and stripped of metadata; the original is not retained.</p>
        <button class="button primary" type="submit">Upload Photo</button>
      </form>
    </div>

    <div class="panel">
      <div class="detail-top">
        <div>
          <div class="tile-meta">
            <span class="preset-tonal badge">{selected.type}</span>
            {#if selected.collectionId}<span class="preset-tonal badge mono">#{selected.collectionId}</span>{/if}
          </div>
          <h1>{selected.name}</h1>
          <p class="tile-brand">{selected.brand}</p>
        </div>
        <div class="button-row">
          <a class="btn-sm" href={`/?screen=form&id=${selected.id}`}>Edit</a>
          <ConfirmAction
            action="/?/deletePolish"
            fields={{ id: selected.id }}
            label="Delete"
            title={`Delete #${selected.id} ${selected.name}?`}
            description="This permanently removes the polish, its photos and ratings. Its ID will not be reused."
            confirmLabel="Delete Permanently"
          />
        </div>
      </div>
      {#each cats as category}
        <p>
          <strong>{category[0].toUpperCase() + category.slice(1)}:</strong>
          {#each selected.tags[category] as tag}
            <span class="preset-tonal badge">{tag}</span>
          {:else}
            —
          {/each}
        </p>
      {/each}
      <h2>Shared Notes</h2>
      <p>{selected.notes || 'No shared notes.'}</p>
      <hr />
      <h2>Attributed Ratings</h2>
      <div class="rating-row rating-own">
        <strong>{data.user.username} (you)</strong>
        <StarRating polishId={selected.id} value={selected.myRating} label={`Your rating for ${selected.name}`} size="lg" showClear />
      </div>
      {#each selected.ratings.filter((rating) => rating.userId !== data.user.id) as rating}
        <div class="rating-row">
          <span>
            <strong>{rating.username}</strong>
            <span class="preset-tonal badge">{rating.active ? 'Read-only' : 'Inactive'}</span>
          </span>
          <StarRating polishId={selected.id} value={rating.value} label={`${rating.username}'s rating`} color={ratingColor(rating.username, rating.active)} readonly />
          {#if !rating.active && data.user.adminMode}
            <ConfirmAction
              action="/?/deleteFormerRating"
              fields={{ polishId: selected.id, userId: rating.userId }}
              label="Delete Rating"
              title={`Delete ${rating.username}'s rating?`}
              description="This permanently removes the former user's rating for this polish."
              confirmLabel="Delete Rating"
            />
          {/if}
        </div>
      {/each}
      <section class="personal-note">
        <h2>Personal Note <span class="muted">(Private)</span></h2>
        <form method="POST" action="/?/savePersonalNote">
          <input type="hidden" name="polishId" value={selected.id} />
          <textarea name="note" rows="4" placeholder="Private note only you can see">{selected.personalNote}</textarea>
          <button class="button primary" type="submit">Save Note</button>
        </form>
      </section>
    </div>
  </section>

{:else if data.screen === 'brands'}
  <section class="page-heading">
    <div>
      <h1>Brands</h1>
      <p class="muted">Names are unique regardless of capitalization.</p>
    </div>
  </section>
  {#if newBrandName.trim() && data.taxonomy.brands.some((brand) => brand.name.toLocaleLowerCase() === newBrandName.trim().toLocaleLowerCase())}
    <p class="banner warning">A brand with that name already exists.</p>
  {/if}
  <form class="panel inline-form" method="POST" action="/?/addBrand">
    <input name="name" placeholder="Brand name" aria-label="Brand name" bind:value={newBrandName} required />
    <input type="url" name="website" placeholder="Website (optional)" aria-label="Website" />
    <button class="button primary" type="submit">Add Brand</button>
  </form>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Brand</th><th>Website</th><th>Polishes</th><th>Actions</th></tr></thead>
      <tbody>
        {#each data.taxonomy.brands as brand}
          <tr>
            <td>
              <form method="POST" action="/?/updateBrand" class="inline-form">
                <input type="hidden" name="id" value={brand.id} />
                <input name="name" value={brand.name} required />
                <input type="url" name="website" value={brand.website} placeholder="Website" />
                <button class="btn-sm" type="submit">Save</button>
              </form>
            </td>
            <td>{#if brand.website}<a href={brand.website} target="_blank" rel="noopener noreferrer">{brand.website}</a>{:else}—{/if}</td>
            <td>{brand.polishCount}</td>
            <td>
              <ConfirmAction
                action="/?/deleteBrand"
                fields={{ id: brand.id }}
                label="Delete"
                title={`Delete ${brand.name}?`}
                description="This permanently removes the brand."
                confirmLabel="Delete Brand"
                disabled={brand.polishCount > 0}
              />
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

{:else if data.screen === 'taxonomy'}
  <h1>Tags &amp; Types</h1>
  <section class="panel">
    <h2>Product Types</h2>
    <form method="POST" action="/?/addType" class="inline-form">
      <input name="name" placeholder="New product type" required />
      <button class="button primary" type="submit">Add Type</button>
    </form>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Type</th><th>In Use</th><th>Action</th></tr></thead>
        <tbody>
          {#each data.taxonomy.types as type}
            <tr>
              <td>
                <form method="POST" action="/?/updateType" class="inline-form">
                  <input type="hidden" name="id" value={type.id} />
                  <input name="name" value={type.name} required />
                  <button class="btn-sm" type="submit">Rename</button>
                </form>
              </td>
              <td>{type.polishCount}</td>
              <td>
                <ConfirmAction
                  action="/?/deleteType"
                  fields={{ id: type.id }}
                  label="Delete"
                  title={`Delete ${type.name}?`}
                  description="This permanently removes the product type."
                  confirmLabel="Delete Type"
                  disabled={type.polishCount > 0}
                />
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
  <div class="taxonomy-grid">
    {#each cats as category}
      <section class="panel">
        <h2>{category[0].toUpperCase() + category.slice(1)}</h2>
        <form method="POST" action="/?/addTag" class="inline-form">
          <input type="hidden" name="category" value={category} />
          <input name="name" placeholder={`New ${category}`} required />
          <button class="button primary" type="submit">Add</button>
        </form>
        <div class="tag-cloud">
          {#each data.taxonomy.tags.filter((tag) => tag.category === category) as tag}
            <TaxonomyTag id={tag.id} name={tag.name} />
          {/each}
        </div>
      </section>
    {/each}
  </div>

{:else if data.screen === 'admin'}
  <h1>Admin &amp; Users</h1>
  {#if !data.user.adminMode}
    <p class="banner warning">
      Admin Mode is off. Account actions are locked.
      {#if data.user.role === 'admin'}<button class="btn-sm" type="button" onclick={openAdminPrompt}>Enable Admin Mode</button>{/if}
    </p>
  {:else}
    <p class="banner success">Admin Mode is on for this session.</p>
  {/if}
  <section class="panel">
    <h2>Household Accounts</h2>
    {#if data.user.adminMode}
      <form method="POST" action="/?/createAccount" class="inline-form">
        <input name="username" placeholder="Username" required />
        <input type="password" name="password" placeholder="Initial password (12+ characters)" minlength="12" required />
        <select name="role"><option value="member">Member</option><option value="admin">Administrator</option></select>
        <button class="button primary" type="submit">Create Account</button>
      </form>
    {/if}
    <div class="table-wrap">
      <table>
        <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Reset password</th><th>Deactivate</th></tr></thead>
        <tbody>
          {#each data.accounts as account}
            <tr>
              <td>{account.username}</td>
              <td>{account.role}</td>
              <td>{account.active ? 'Active' : 'Inactive'}</td>
              <td>
                <form method="POST" action="/?/resetPassword" class="inline-form">
                  <input type="hidden" name="userId" value={account.id} />
                  <input type="password" name="password" placeholder="New password (12+)" minlength="12" required disabled={!data.user.adminMode} />
                  <button class="btn-sm" type="submit" disabled={!data.user.adminMode}>Reset</button>
                </form>
              </td>
              <td>
                <ConfirmAction
                  action="/?/deactivateAccount"
                  fields={{ userId: account.id }}
                  label="Deactivate"
                  title={`Deactivate ${account.username}?`}
                  description="Their ratings remain attributed to this identity."
                  confirmLabel="Deactivate"
                  disabled={!data.user.adminMode || !account.active || isLastActiveAdmin(account)}
                />
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
  <section class="panel">
    <h2>Daily Backups</h2>
    <p>Scheduled daily at 2:00 a.m. server-local time. Keep the 3 most recent verified archives in the separate backup mount.</p>
    <p class="muted">Daily backups run at the configured server-local time. Manual verified backups and three-archive retention are also available.</p>
    <form method="POST" action="/?/backupNow"><button class="button" type="submit" disabled={!data.user.adminMode}>Run Backup Now</button></form>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Archive</th><th>Size</th><th>Status</th></tr></thead>
        <tbody>
          {#each data.backups as backup}
            <tr><td class="mono">{backup.name}</td><td>{(backup.size / 1024 / 1024).toFixed(2)} MB</td><td>Verified</td></tr>
          {:else}<tr><td colspan="3">No successful backups yet.</td></tr>{/each}
        </tbody>
      </table>
    </div>
  </section>

{:else if data.screen === 'logs'}
  <h1>Operational Logs</h1>
  <p class="muted">Structured completion entries. Passwords and personal-note text are excluded.</p>
  {#each data.logs as entry}
    <pre class={`log-entry log-${entry.level}`}>{JSON.stringify(entry, null, 2)}</pre>
  {:else}<p class="panel empty">No operation log entries yet.</p>{/each}
{:else}
  <div class="panel empty"><h1>Polish not found</h1><a class="button" href="/">Back to inventory</a></div>
{/if}