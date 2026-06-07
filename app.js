// Netflix Clone - Main Application Orchestrator

document.addEventListener("DOMContentLoaded", () => {
  // --- 1. Engine & State Initialization ---
  // Load custom uploads from localStorage and prepend to database
  const loadCustomUploads = () => {
    const customUploads = JSON.parse(localStorage.getItem("netflix_clone_custom_uploads")) || [];
    customUploads.forEach(movie => {
      if (!MOVIES_DATABASE.some(m => m.id === movie.id)) {
        MOVIES_DATABASE.unshift(movie);
      }
    });
  };
  loadCustomUploads();

  const recommender = new RecommenderEngine(MOVIES_DATABASE);
  const searchEngine = new SearchEngine(MOVIES_DATABASE);
  
  // App state
  const state = {
    currentCategory: "home",
    activeMovie: null,
    myList: JSON.parse(localStorage.getItem("netflix_clone_mylist")) || [],
    likes: recommender.getLikes(),
    searchQuery: "",
    lastScrollY: 0,
    userRole: localStorage.getItem("netflix_clone_user_role") || "viewer"
  };

  // Cache display DOM selectors
  const domNodesDisplay = document.getElementById("perf-dom-nodes");
  const totalMoviesDisplay = document.getElementById("perf-total-movies");
  const savingDisplay = document.getElementById("perf-saving");
  virtualizer.setStatsDisplay(domNodesDisplay, totalMoviesDisplay, savingDisplay);

  // --- 2. Movie Card Template Renderer ---
  /**
   * Generates a movie card HTML string.
   * Utilizes dynamic image loading and deferred video loading for peak performance.
   */
  const renderMovieCard = (movie, isOriginal = false) => {
    const isLiked = state.likes.includes(movie.id) ? "❤️" : "👍";
    const isInList = state.myList.includes(movie.id) ? "✓" : "＋";
    
    const imageSrc = isOriginal ? movie.posterUrl : movie.backdropUrl;
    const cardHeightClass = isOriginal ? "originals" : "";

    return `
      <div class="movie-card" data-id="${movie.id}">
        <!-- Image is lazy loaded implicitly or handled by AssetsManager -->
        <img src="${imageSrc}" alt="${movie.title}" loading="lazy">
        
        <!-- Video element remains sourceless until hovered (Critical Network Optimization) -->
        <video class="card-video-preview" loop muted playsinline></video>
        
        <div class="movie-card-overlay">
          <div class="card-title">${movie.title}</div>
          <div class="card-info">
            <span class="match-badge">${movie.matchPercentage}% Match</span>
            <span class="badge-hd">${movie.rating}</span>
            <span>${movie.duration}</span>
          </div>
          <div class="card-genres">
            ${movie.genres.slice(0, 2).join(" • ")}
          </div>
        </div>
      </div>
    `;
  };

  // --- 3. Register & Observe Rows ---
  const registerAllRows = () => {
    // Row 1: Netflix Originals (Vertical)
    const originalsRow = document.getElementById("row-originals");
    const originalsData = MOVIES_DATABASE.filter(m => m.isOriginal);
    virtualizer.registerRow("originals", originalsRow, originalsData, true, renderMovieCard);

    // Row 2: Personalized recommendations
    const personalizedRow = document.getElementById("row-personalized");
    const personalizedData = recommender.getPersonalizedRecommendations(12);
    virtualizer.registerRow("personalized", personalizedRow, personalizedData, false, renderMovieCard);

    // Row 3: Trending Now
    const trendingRow = document.getElementById("row-trending");
    const trendingData = [...MOVIES_DATABASE].sort((a, b) => b.matchPercentage - a.matchPercentage);
    virtualizer.registerRow("trending", trendingRow, trendingData, false, renderMovieCard);

    // Row 4: Action
    const actionRow = document.getElementById("row-action");
    const actionData = MOVIES_DATABASE.filter(m => m.genres.includes("Action"));
    virtualizer.registerRow("action", actionRow, actionData, false, renderMovieCard);

    // Row 5: Comedy
    const comedyRow = document.getElementById("row-comedy");
    const comedyData = MOVIES_DATABASE.filter(m => m.genres.includes("Comedy"));
    virtualizer.registerRow("comedy", comedyRow, comedyData, false, renderMovieCard);

    // Row 6: Sci-Fi
    const scifiRow = document.getElementById("row-scifi");
    const scifiData = MOVIES_DATABASE.filter(m => m.genres.includes("Sci-Fi"));
    virtualizer.registerRow("scifi", scifiRow, scifiData, false, renderMovieCard);

    // Row 7: Horror
    const horrorRow = document.getElementById("row-horror");
    const horrorData = MOVIES_DATABASE.filter(m => m.genres.includes("Horror"));
    virtualizer.registerRow("horror", horrorRow, horrorData, false, renderMovieCard);

    // Row 8: Documentaries
    const documentaryRow = document.getElementById("row-documentary");
    const documentaryData = MOVIES_DATABASE.filter(m => m.genres.includes("Documentary"));
    virtualizer.registerRow("documentary", documentaryRow, documentaryData, false, renderMovieCard);

    // Initialize Vertical Lazy Observer
    const lazyObserver = virtualizer.initVerticalLazyLoading();
    
    // Begin observing each container
    document.querySelectorAll(".movie-row").forEach(row => {
      lazyObserver.observe(row);
    });
  };

  // --- 4. Interactive Card Event Handlers (Event Delegation & Hover Previews) ---
  const rowsContainer = document.getElementById("rows-container");

  // Dynamic Video Preview Activation on Hover (Deferred Source Loading)
  rowsContainer.addEventListener("mouseover", (e) => {
    const card = e.target.closest(".movie-card");
    if (!card) return;

    const video = card.querySelector(".card-video-preview");
    if (video && !video.src) {
      const movieId = card.dataset.id;
      const movie = MOVIES_DATABASE.find(m => m.id === movieId);
      if (movie) {
        // Load the video source only now (prevents premature network downloads)
        video.src = movie.videoUrl;
        video.play().catch(err => console.log("Autoplay blocked/canceled:", err));
      }
    } else if (video && video.paused) {
      video.play().catch(err => {});
    }
  });

  rowsContainer.addEventListener("mouseout", (e) => {
    const card = e.target.closest(".movie-card");
    if (!card) return;

    // Check if mouse left the card boundary entirely
    const relatedTarget = e.relatedTarget;
    if (relatedTarget && card.contains(relatedTarget)) return;

    const video = card.querySelector(".card-video-preview");
    if (video) {
      video.pause();
    }
  });

  // Clicking cards opens details modal
  rowsContainer.addEventListener("click", (e) => {
    const card = e.target.closest(".movie-card");
    if (!card) return;

    const movieId = card.dataset.id;
    const movie = MOVIES_DATABASE.find(m => m.id === movieId);
    if (movie) {
      openDetailModal(movie);
    }
  });

  // --- 5. Hero Banner Control ---
  const initHeroBanner = () => {
    const heroMovie = MOVIES_DATABASE[0]; // Cosmic Odyssey
    const banner = document.getElementById("hero-banner");
    
    // Set banner backdrop image
    banner.style.backgroundImage = `linear-gradient(to right, rgba(0, 0, 0, 0.8) 0%, rgba(0, 0, 0, 0.2) 60%, transparent 100%), url('${heroMovie.backdropUrl}')`;
    
    // Set banner meta details
    document.getElementById("hero-title").innerText = heroMovie.title;
    document.getElementById("hero-match").innerText = `${heroMovie.matchPercentage}% Match`;
    document.getElementById("hero-year").innerText = heroMovie.year;
    document.getElementById("hero-duration").innerText = heroMovie.duration;
    document.getElementById("hero-synopsis").innerText = heroMovie.description;

    // Connect banner action buttons
    document.getElementById("hero-play-btn").onclick = () => playMovie(heroMovie);
    document.getElementById("hero-info-btn").onclick = () => openDetailModal(heroMovie);

    // Preload hero assets
    assetsManager.preloadHeroAssets(MOVIES_DATABASE);
  };

  // --- 6. Movie Detail Modal Controllers ---
  const detailModal = document.getElementById("detail-modal");
  const modalVideo = document.getElementById("modal-header-video");
  const modalPlayBtn = document.getElementById("modal-play-btn");
  const modalListBtn = document.getElementById("modal-list-btn");
  const modalLikeBtn = document.getElementById("modal-like-btn");
  const recsGrid = document.getElementById("modal-recommendations-grid");

  const openDetailModal = (movie) => {
    state.activeMovie = movie;
    
    // Track user behavior in recommendation engine
    recommender.addToWatchHistory(movie.id);

    // Load content
    document.getElementById("modal-title").innerText = movie.title;
    document.getElementById("modal-synopsis").innerText = movie.description;
    document.getElementById("modal-match").innerText = `${movie.matchPercentage}% Match`;
    document.getElementById("modal-year").innerText = movie.year;
    document.getElementById("modal-rating").innerText = movie.rating;
    document.getElementById("modal-duration").innerText = movie.duration;

    document.getElementById("modal-cast").innerHTML = `<span>Cast:</span> ${movie.cast.join(", ")}`;
    document.getElementById("modal-genres").innerHTML = `<span>Genres:</span> ${movie.genres.join(", ")}`;
    document.getElementById("modal-tags").innerHTML = `<span>This Movie Is:</span> ${movie.tags.join(", ")}`;

    // Set background / preview video
    const headerBg = document.getElementById("modal-header-bg");
    headerBg.style.backgroundImage = `url('${movie.backdropUrl}')`;
    
    modalVideo.src = movie.videoUrl;
    modalVideo.style.opacity = "0";
    modalVideo.oncanplay = () => {
      modalVideo.style.opacity = "1";
    };

    // Play action
    modalPlayBtn.onclick = () => {
      closeDetailModal();
      playMovie(movie);
    };

    // Update buttons states
    updateModalActionButtons(movie.id);

    // Dynamic 'More Like This' Recommendation Section (Jaccard Content Filtering)
    const similarMovies = recommender.getSimilarMovies(movie, 6);
    recsGrid.innerHTML = similarMovies.map(sim => `
      <div class="recommendation-card" data-id="${sim.id}">
        <div class="rec-thumbnail" style="background-image: url('${sim.backdropUrl}')">
          <span class="rec-duration">${sim.duration}</span>
        </div>
        <div class="rec-body">
          <div class="rec-header">
            <span class="rec-match">${sim.matchPercentage}% Match</span>
            <span class="badge-hd">${sim.rating}</span>
          </div>
          <div class="rec-title">${sim.title}</div>
          <div class="rec-synopsis">${sim.description}</div>
        </div>
      </div>
    `).join("");

    // Modal recommendations clicks (switches active detail view)
    recsGrid.querySelectorAll(".recommendation-card").forEach(card => {
      card.addEventListener("click", () => {
        const nextId = card.dataset.id;
        const nextMovie = MOVIES_DATABASE.find(m => m.id === nextId);
        if (nextMovie) {
          // Slide in the next details smoothly
          openDetailModal(nextMovie);
          detailModal.scrollTop = 0;
        }
      });
    });

    // Show modal
    detailModal.classList.add("active");
    document.body.style.overflow = "hidden"; // Prevent background body scroll
  };

  const closeDetailModal = () => {
    detailModal.classList.remove("active");
    modalVideo.pause();
    modalVideo.src = ""; // Clear src to stop bandwidth usage
    document.body.style.overflow = "auto";
  };

  const updateModalActionButtons = (movieId) => {
    // My List state
    if (state.myList.includes(movieId)) {
      modalListBtn.innerText = "✓";
      modalListBtn.title = "Remove from My List";
      modalListBtn.classList.add("active");
    } else {
      modalListBtn.innerText = "＋";
      modalListBtn.title = "Add to My List";
      modalListBtn.classList.remove("active");
    }

    // Like state
    if (state.likes.includes(movieId)) {
      modalLikeBtn.innerText = "❤️";
      modalLikeBtn.title = "Liked";
    } else {
      modalLikeBtn.innerText = "👍";
      modalLikeBtn.title = "Like This Movie";
    }
  };

  // Toggle my list
  modalListBtn.onclick = () => {
    if (!state.activeMovie) return;
    const movieId = state.activeMovie.id;
    const index = state.myList.indexOf(movieId);
    
    if (index === -1) {
      state.myList.push(movieId);
    } else {
      state.myList.splice(index, 1);
    }
    
    localStorage.setItem("netflix_clone_mylist", JSON.stringify(state.myList));
    updateModalActionButtons(movieId);

    // Re-render user profile lists if viewing list tab
    if (state.currentCategory === "mylist") {
      renderMyListGrid();
    }
  };

  // Toggle like
  modalLikeBtn.onclick = () => {
    if (!state.activeMovie) return;
    const movieId = state.activeMovie.id;
    recommender.toggleLike(movieId);
    state.likes = recommender.getLikes();
    
    updateModalActionButtons(movieId);

    // Recalculate 'Top Picks for You' row dynamically (Personalization Engine)
    const personalizedRow = document.getElementById("row-personalized");
    const personalizedData = recommender.getPersonalizedRecommendations(12);
    
    const rowData = virtualizer.monitoredRows.get("personalized");
    if (rowData) {
      rowData.movies = personalizedData;
      if (rowData.isInitialized) {
        virtualizer.virtualizeHorizontalScroll(rowData);
      }
    }
  };

  document.getElementById("modal-close-btn").onclick = closeDetailModal;
  
  // Close modal clicking outside container
  detailModal.onclick = (e) => {
    if (e.target === detailModal) {
      closeDetailModal();
    }
  };

  // --- 7. Fullscreen Custom Video Player ---
  const playerOverlay = document.getElementById("video-player-overlay");
  const playerVideo = document.getElementById("player-video-element");
  const playerPlayBtn = document.getElementById("player-play-btn");
  const playerVolumeBtn = document.getElementById("player-volume-btn");
  const playerVolumeSlider = document.getElementById("player-volume-slider");
  const playerVolumeProgress = document.getElementById("player-volume-progress");
  const playerScrubber = document.getElementById("player-scrubber");
  const playerScrubberProgress = document.getElementById("player-scrubber-progress");
  const playerTimeDisplay = document.getElementById("player-time-display");
  const playerBackBtn = document.getElementById("player-back-btn");
  const playerFullscreenBtn = document.getElementById("player-fullscreen-btn");

  let playerActivityTimer = null;

  const playMovie = (movie) => {
    playerOverlay.classList.add("active");
    document.body.style.overflow = "hidden";
    
    document.getElementById("player-title-display").innerText = movie.title;
    playerVideo.src = movie.videoUrl;
    playerVideo.play().catch(err => console.log("Video playback error:", err));

    // Show controls initially
    triggerPlayerActivity();
  };

  const closePlayer = () => {
    playerVideo.pause();
    playerVideo.src = "";
    playerOverlay.classList.remove("active");
    document.body.style.overflow = "auto";
  };

  const togglePlayerPlay = () => {
    const playIcon = playerPlayBtn.querySelector("#play-icon");
    if (playerVideo.paused) {
      playerVideo.play();
      playIcon.innerHTML = `<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>`;
    } else {
      playerVideo.pause();
      playIcon.innerHTML = `<polygon points="5,3 19,12 5,21"></polygon>`;
    }
  };

  // Controls Visibility Timer (Fades controls out when mouse is idle)
  const triggerPlayerActivity = () => {
    playerOverlay.classList.add("user-active");
    clearTimeout(playerActivityTimer);
    playerActivityTimer = setTimeout(() => {
      playerOverlay.classList.remove("user-active");
    }, 3500);
  };

  playerOverlay.onmousemove = triggerPlayerActivity;
  playerOverlay.onclick = triggerPlayerActivity;

  playerPlayBtn.onclick = togglePlayerPlay;
  playerBackBtn.onclick = closePlayer;

  // 10s Rewind/Forward
  document.getElementById("player-rewind-btn").onclick = () => {
    playerVideo.currentTime = Math.max(0, playerVideo.currentTime - 10);
  };

  document.getElementById("player-forward-btn").onclick = () => {
    playerVideo.currentTime = Math.min(playerVideo.duration, playerVideo.currentTime + 10);
  };

  // Video Time Update & Timeline Progress Scrubber
  const formatTime = (seconds) => {
    if (isNaN(seconds)) return "00:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  playerVideo.ontimeupdate = () => {
    if (playerVideo.duration) {
      const percentage = (playerVideo.currentTime / playerVideo.duration) * 100;
      playerScrubberProgress.style.width = `${percentage}%`;
      playerTimeDisplay.innerText = `${formatTime(playerVideo.currentTime)} / ${formatTime(playerVideo.duration)}`;
    }
  };

  // Scrub/Seek inside video
  playerScrubber.onclick = (e) => {
    const rect = playerScrubber.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const percentage = clickX / rect.width;
    playerVideo.currentTime = percentage * playerVideo.duration;
  };

  // Volume operations
  let currentVolume = 1;
  const setVolume = (val) => {
    currentVolume = val;
    playerVideo.volume = val;
    playerVolumeProgress.style.width = `${val * 100}%`;
    
    // Icon toggle
    const volIcon = playerVolumeBtn.querySelector("#volume-icon");
    if (val === 0) {
      volIcon.innerHTML = `<line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>`;
    } else {
      volIcon.innerHTML = `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>`;
    }
  };

  playerVolumeBtn.onclick = () => {
    if (playerVideo.volume > 0) {
      setVolume(0);
    } else {
      setVolume(currentVolume || 1);
    }
  };

  playerVolumeSlider.onclick = (e) => {
    const rect = playerVolumeSlider.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const volVal = Math.min(1, Math.max(0, clickX / rect.width));
    setVolume(volVal);
  };

  // Fullscreen support
  playerFullscreenBtn.onclick = () => {
    if (!document.fullscreenElement) {
      playerOverlay.requestFullscreen().catch(err => {
        console.log(`Fullscreen error: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  // --- 8. Navigation, Routing & Expanding Search ---
  const header = document.getElementById("main-navbar");
  
  // Navbar scroll background transitions
  window.addEventListener("scroll", () => {
    if (window.scrollY > 20) {
      header.classList.add("scrolled");
    } else {
      header.classList.remove("scrolled");
    }
  });

  // Search input expansion toggling
  const searchContainer = document.getElementById("search-container");
  const searchToggleBtn = document.getElementById("search-toggle-btn");
  const searchInputField = document.getElementById("search-input-field");
  const searchPage = document.getElementById("search-results-page");
  const homePage = document.getElementById("homepage-content");
  const searchHeader = document.getElementById("search-results-header");
  const searchGrid = document.getElementById("search-results-grid");

  searchToggleBtn.onclick = (e) => {
    e.stopPropagation();
    searchContainer.classList.add("active");
    searchInputField.focus();
  };

  // Collapse search when clicking outside
  document.addEventListener("click", (e) => {
    if (!searchContainer.contains(e.target) && searchInputField.value.trim() === "") {
      searchContainer.classList.remove("active");
    }
  });

  // Debounced search trigger (avoids expensive layout recalculations)
  const handleSearch = searchEngine.debounce((query) => {
    state.searchQuery = query;
    
    if (query === "") {
      // Return to homepage
      searchPage.classList.remove("active");
      homePage.style.display = "block";
      state.currentCategory = "home";
      updateActiveMenuTab();
    } else {
      // Perform search using relevance match algorithm
      const matches = searchEngine.search(query);
      
      // Hide home, show search page
      homePage.style.display = "none";
      searchPage.classList.add("active");
      
      searchHeader.innerText = `Search results for "${query}"`;
      
      if (matches.length === 0) {
        searchGrid.innerHTML = `<div style="grid-column: 1/-1; padding: 40px 0; color: #808080; text-align: center;">No matches found. Check your spelling or try another title.</div>`;
      } else {
        // Render search results inside grid (no virtualization needed here since count is small)
        searchGrid.innerHTML = matches.map(movie => renderMovieCard(movie, false)).join("");
      }
    }
  }, 250);

  searchInputField.addEventListener("input", (e) => {
    handleSearch(e.target.value);
  });

  // Navigation menu page switching
  const menuTabs = {
    "menu-home": "home",
    "menu-tv": "tv",
    "menu-movies": "movies",
    "menu-popular": "popular",
    "menu-list": "mylist"
  };

  const updateActiveMenuTab = () => {
    document.querySelectorAll(".nav-menu li").forEach(li => {
      li.classList.remove("active");
    });
    
    const activeId = Object.keys(menuTabs).find(key => menuTabs[key] === state.currentCategory);
    if (activeId) {
      document.getElementById(activeId).classList.add("active");
    }
  };

  const renderMyListGrid = () => {
    searchHeader.innerText = "My List";
    
    if (state.myList.length === 0) {
      searchGrid.innerHTML = `<div style="grid-column: 1/-1; padding: 80px 0; color: #808080; text-align: center; font-size: 1.1rem;">You haven't added any titles to your list yet.</div>`;
    } else {
      const myListMovies = MOVIES_DATABASE.filter(m => state.myList.includes(m.id));
      searchGrid.innerHTML = myListMovies.map(movie => renderMovieCard(movie, false)).join("");
    }
  };

  const renderCategoryGrid = (categoryName) => {
    let filteredMovies = [];
    
    if (categoryName === "tv") {
      searchHeader.innerText = "TV Shows";
      filteredMovies = MOVIES_DATABASE.filter(m => m.duration.includes("Season") || m.duration.includes("Episode"));
    } else if (categoryName === "movies") {
      searchHeader.innerText = "Movies";
      filteredMovies = MOVIES_DATABASE.filter(m => !m.duration.includes("Season") && !m.duration.includes("Episode"));
    } else if (categoryName === "popular") {
      searchHeader.innerText = "New & Popular";
      filteredMovies = [...MOVIES_DATABASE].sort((a, b) => b.year - a.year);
    }

    searchGrid.innerHTML = filteredMovies.map(movie => renderMovieCard(movie, false)).join("");
  };

  // Route switching
  Object.keys(menuTabs).forEach(tabId => {
    const tabElement = document.getElementById(tabId);
    
    tabElement.addEventListener("click", (e) => {
      e.preventDefault();
      
      const targetCategory = menuTabs[tabId];
      state.currentCategory = targetCategory;
      updateActiveMenuTab();

      // Reset search field
      searchInputField.value = "";
      state.searchQuery = "";
      searchContainer.classList.remove("active");

      if (targetCategory === "home") {
        // Return to main layout
        searchPage.classList.remove("active");
        homePage.style.display = "block";
        
        // Re-virtualize rows
        virtualizer.handleResize();
      } else {
        // Hide normal homepage sections
        homePage.style.display = "none";
        searchPage.classList.add("active");

        if (targetCategory === "mylist") {
          renderMyListGrid();
        } else {
          renderCategoryGrid(targetCategory);
        }
      }
    });
  });

  // Clicking Logo returns to home
  document.getElementById("nav-logo").onclick = (e) => {
    e.preventDefault();
    document.getElementById("menu-home").click();
  };

  // Clicking cards inside Search results/Category grid opens modal too
  searchGrid.addEventListener("click", (e) => {
    const card = e.target.closest(".movie-card");
    if (!card) return;

    const movieId = card.dataset.id;
    const movie = MOVIES_DATABASE.find(m => m.id === movieId);
    if (movie) {
      openDetailModal(movie);
    }
  });

  // Attach search result cards hover video previews
  searchGrid.addEventListener("mouseover", (e) => {
    const card = e.target.closest(".movie-card");
    if (!card) return;

    const video = card.querySelector(".card-video-preview");
    if (video && !video.src) {
      const movieId = card.dataset.id;
      const movie = MOVIES_DATABASE.find(m => m.id === movieId);
      if (movie) {
        video.src = movie.videoUrl;
        video.play().catch(err => {});
      }
    } else if (video && video.paused) {
      video.play().catch(err => {});
    }
  });

  searchGrid.addEventListener("mouseout", (e) => {
    const card = e.target.closest(".movie-card");
    if (!card) return;

    const relatedTarget = e.relatedTarget;
    if (relatedTarget && card.contains(relatedTarget)) return;

    const video = card.querySelector(".card-video-preview");
    if (video) {
      video.pause();
    }
  });

  // --- 8b. User Roles & Video Upload Controller ---
  const profileBtn = document.getElementById("profile-btn");
  const profileDropdown = document.getElementById("profile-dropdown");
  const dropdownItems = document.querySelectorAll(".profile-dropdown .dropdown-item");
  const menuUpload = document.getElementById("menu-upload");
  const uploadModal = document.getElementById("upload-modal");
  const uploadCloseBtn = document.getElementById("upload-close-btn");
  const uploadCancelBtn = document.getElementById("upload-cancel-btn");
  const movieUploadForm = document.getElementById("movie-upload-form");

  // Apply visual changes based on active role
  const applyUserRoleUI = () => {
    const isUploader = state.userRole === "uploader";
    
    // Update profile icon text & class
    profileBtn.innerText = isUploader ? "U" : "V";
    if (isUploader) {
      profileBtn.classList.add("uploader-active");
    } else {
      profileBtn.classList.remove("uploader-active");
    }

    // Toggle navbar upload action visibility
    menuUpload.style.display = isUploader ? "block" : "none";

    // Update active state in dropdown
    dropdownItems.forEach(item => {
      if (item.dataset.role === state.userRole) {
        item.classList.add("active");
      } else {
        item.classList.remove("active");
      }
    });
  };

  // Profile icon dropdown toggling
  profileBtn.onclick = (e) => {
    e.stopPropagation();
    profileDropdown.classList.toggle("active");
  };

  // Close dropdown on outside click
  document.addEventListener("click", (e) => {
    if (profileDropdown && !profileDropdown.contains(e.target) && e.target !== profileBtn) {
      profileDropdown.classList.remove("active");
    }
  });

  // Switch role selection
  dropdownItems.forEach(item => {
    item.addEventListener("click", () => {
      const selectedRole = item.dataset.role;
      state.userRole = selectedRole;
      localStorage.setItem("netflix_clone_user_role", selectedRole);
      applyUserRoleUI();
      profileDropdown.classList.remove("active");
      
      // If we are currently in Viewer role, hide the upload modal just in case
      if (selectedRole === "viewer") {
        closeUploadModal();
      }
    });
  });

  // Upload modal controllers
  const openUploadModal = () => {
    uploadModal.classList.add("active");
    document.body.style.overflow = "hidden";
  };

  const closeUploadModal = () => {
    uploadModal.classList.remove("active");
    document.body.style.overflow = "auto";
    movieUploadForm.reset();
    
    // Reset any error visual markings
    movieUploadForm.querySelectorAll(".error-msg").forEach(span => span.style.display = "none");
    movieUploadForm.querySelectorAll("input, select, textarea").forEach(el => el.classList.remove("invalid"));
  };

  menuUpload.onclick = (e) => {
    e.preventDefault();
    openUploadModal();
  };

  uploadCloseBtn.onclick = closeUploadModal;
  uploadCancelBtn.onclick = closeUploadModal;

  // Close upload modal on clicking backdrop
  uploadModal.onclick = (e) => {
    if (e.target === uploadModal) {
      closeUploadModal();
    }
  };

  // Synchronize all virtualized rows with the updated database
  const updateAllMonitoredRows = () => {
    const trendingData = [...MOVIES_DATABASE].sort((a, b) => b.matchPercentage - a.matchPercentage);
    const personalizedData = recommender.getPersonalizedRecommendations(12);

    const rowUpdates = {
      "trending": trendingData,
      "personalized": personalizedData,
      "action": MOVIES_DATABASE.filter(m => m.genres.includes("Action")),
      "comedy": MOVIES_DATABASE.filter(m => m.genres.includes("Comedy")),
      "scifi": MOVIES_DATABASE.filter(m => m.genres.includes("Sci-Fi")),
      "horror": MOVIES_DATABASE.filter(m => m.genres.includes("Horror")),
      "documentary": MOVIES_DATABASE.filter(m => m.genres.includes("Documentary")),
      "originals": MOVIES_DATABASE.filter(m => m.isOriginal)
    };

    Object.keys(rowUpdates).forEach(rowId => {
      const rowData = virtualizer.monitoredRows.get(rowId);
      if (rowData) {
        rowData.movies = rowUpdates[rowId];
        if (rowData.isInitialized) {
          virtualizer.virtualizeHorizontalScroll(rowData);
        }
      }
    });
  };

  // Handle movie submission
  movieUploadForm.onsubmit = (e) => {
    e.preventDefault();
    
    // Simple validation
    let isFormValid = true;
    const requiredElements = movieUploadForm.querySelectorAll("[required]");
    
    requiredElements.forEach(el => {
      const errorSpan = el.parentElement.querySelector(".error-msg");
      if (!el.value.trim()) {
        isFormValid = false;
        el.classList.add("invalid");
        if (errorSpan) errorSpan.style.display = "block";
      } else {
        el.classList.remove("invalid");
        if (errorSpan) errorSpan.style.display = "none";
      }
    });

    if (!isFormValid) return;

    // Build the new movie object
    const titleVal = document.getElementById("upload-title").value.trim();
    const genreVal = document.getElementById("upload-genre").value;
    const ratingVal = document.getElementById("upload-rating").value;
    const yearVal = parseInt(document.getElementById("upload-year").value) || 2026;
    const durationVal = document.getElementById("upload-duration").value.trim();
    const videoUrlVal = document.getElementById("upload-video-url").value.trim();
    const backdropUrlVal = document.getElementById("upload-backdrop-url").value.trim();
    const posterUrlVal = document.getElementById("upload-poster-url").value.trim();
    const descriptionVal = document.getElementById("upload-description").value.trim();
    
    // Parse optional comma-separated fields
    const castInput = document.getElementById("upload-cast").value.trim();
    const castVal = castInput ? castInput.split(",").map(c => c.trim()) : ["Unknown Cast"];
    
    const tagsInput = document.getElementById("upload-tags").value.trim();
    const tagsVal = tagsInput ? tagsInput.split(",").map(t => t.trim()) : [genreVal.toLowerCase()];

    const newMovie = {
      id: "uploaded_" + Date.now(),
      title: titleVal,
      description: descriptionVal,
      backdropUrl: backdropUrlVal,
      posterUrl: posterUrlVal,
      videoUrl: videoUrlVal,
      genres: [genreVal],
      tags: tagsVal,
      rating: ratingVal,
      year: yearVal,
      duration: durationVal,
      matchPercentage: Math.floor(Math.random() * 15) + 84, // Random match between 84% and 98%
      cast: castVal,
      isOriginal: false
    };

    // Save locally
    const customUploads = JSON.parse(localStorage.getItem("netflix_clone_custom_uploads")) || [];
    customUploads.unshift(newMovie);
    localStorage.setItem("netflix_clone_custom_uploads", JSON.stringify(customUploads));

    // Prepend to active movie database so search engines and rows have it
    MOVIES_DATABASE.unshift(newMovie);

    // Refresh rows
    updateAllMonitoredRows();

    // Close form
    closeUploadModal();
  };

  // Initialize UI role
  applyUserRoleUI();

  // --- 9. Startup/Trigger ---
  initHeroBanner();
  registerAllRows();
});
