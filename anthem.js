// Keep the original artwork if this page has no recording attached.
(() => {
  const audio = document.querySelector('#anthem-track');
  if (!audio?.getAttribute('src')) return;

  const player = audio.closest('.anthem');
  const toggle = player.querySelector('.record-toggle');
  const timeline = player.querySelector('.song-timeline');
  const slider = timeline.querySelector('input');
  const elapsed = timeline.querySelector('.elapsed');
  const duration = timeline.querySelector('.duration');
  const status = player.querySelector('.song-status');
  const title = audio.getAttribute('aria-label') || 'the Aussie Wide RP anthem';
  const clock = seconds => Math.floor(seconds / 60) + ':' +
    String(Math.floor(seconds % 60)).padStart(2, '0');

  function updateTime() {
    const length = audio.duration;
    if (!Number.isFinite(length) || length <= 0) return;
    const time = audio.ended ? length : Math.min(length, audio.currentTime);
    const total = clock(Math.round(length));
    const position = audio.ended ? total : clock(time);
    elapsed.textContent = position;
    duration.textContent = total;
    slider.disabled = false;
    slider.max = String(length);
    slider.value = String(time);
    slider.style.setProperty('--progress', (time / length * 100) + '%');
    slider.setAttribute('aria-valuetext', position + ' of ' + total);
  }

  function sync(spinning = false) {
    const active = !audio.paused && !audio.ended && !audio.error;
    const action = active ? 'Pause' : audio.ended ? 'Replay' : 'Play';
    const label = action + ' ' + title;
    player.classList.toggle('is-active', active);
    player.classList.toggle('is-finished', audio.ended);
    player.classList.toggle('is-spinning', active && spinning && !audio.seeking);
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }

  function failed() {
    audio.pause();
    sync();
    status.textContent = 'Couldn’t play the song. Press play to try again.';
  }

  toggle.addEventListener('click', async () => {
    status.textContent = '';
    if (!audio.paused && !audio.ended && !audio.error) {
      audio.pause();
      return;
    }
    if (audio.error) audio.load();
    if (audio.ended) audio.currentTime = 0;
    try {
      await audio.play();
    } catch (err) {
      // A quick second click legitimately cancels an outstanding play request.
      if (err.name !== 'AbortError') failed();
    }
  });

  slider.addEventListener('input', () => {
    if (slider.disabled) return;
    audio.currentTime = Number(slider.value);
    updateTime();
  });

  // Drive rotation from playback events, never from an assumed song duration.
  for (const event of ['play', 'waiting', 'seeking', 'pause', 'ended', 'emptied']) {
    audio.addEventListener(event, () => sync());
  }
  audio.addEventListener('playing', () => {
    status.textContent = '';
    sync(true);
  });
  audio.addEventListener('seeked', () => sync(audio.readyState >= 3));
  audio.addEventListener('error', failed);
  for (const event of ['loadedmetadata', 'durationchange', 'timeupdate', 'ended']) {
    audio.addEventListener(event, updateTime);
  }

  // Keep the native player available if scripting is disabled.
  audio.hidden = true;
  toggle.hidden = timeline.hidden = false;
  player.classList.add('has-song');
  sync();
  updateTime();
  if (audio.error) failed();
})();
