// Performance Cache & Smart Preloader Algorithm

class AssetsManager {
  constructor() {
    this.preloadedUrls = new Set();
    this.hoverPrefetchTimer = null;
  }

  /**
   * Triggers a browser background download for an image URL and caches it in memory
   */
  preloadImage(url) {
    if (!url || this.preloadedUrls.has(url)) return;

    const img = new Image();
    img.onload = () => {
      this.preloadedUrls.add(url);
    };
    img.src = url;
  }

  /**
   * Preload critical hero banner images immediately (High priority)
   */
  preloadHeroAssets(movies) {
    movies.slice(0, 3).forEach(movie => {
      if (movie.backdropUrl) {
        this.preloadImage(movie.backdropUrl);
      }
    });
  }

  /**
   * Preload visible row images (Medium priority)
   */
  preloadVisibleRowAssets(movies, limit = 6) {
    movies.slice(0, limit).forEach(movie => {
      if (movie.posterUrl) {
        this.preloadImage(movie.posterUrl);
      }
    });
  }

  /**
   * Predicts scroll intentions based on user mouse interaction
   * Preloads adjacent images when a user hovers over horizontal scroll buttons
   */
  attachPredictiveListeners(rowContainer, rowData) {
    const arrowLeft = rowContainer.querySelector('.slider-arrow-left');
    const arrowRight = rowContainer.querySelector('.slider-arrow-right');

    if (!arrowLeft || !arrowRight) return;

    // Hovering the right arrow indicates intent to view next cards
    arrowRight.addEventListener('mouseenter', () => {
      // Find cards currently offscreen to the right
      const slider = rowContainer.querySelector('.slider-container');
      if (!slider) return;

      const currentScroll = slider.scrollLeft;
      const viewportWidth = slider.clientWidth;
      
      const { width: cardWidth, gap: cardGap } = virtualizer.getCardDimensions(rowData.isOriginal);
      const itemWidth = cardWidth + cardGap;

      // Index of last visible card
      const lastVisibleIndex = Math.ceil((currentScroll + viewportWidth) / itemWidth);
      
      // Preload next 5 cards ahead of scroll
      const startPreload = lastVisibleIndex;
      const endPreload = Math.min(rowData.movies.length - 1, startPreload + 5);

      for (let i = startPreload; i <= endPreload; i++) {
        const movie = rowData.movies[i];
        if (movie && movie.posterUrl) {
          this.preloadImage(movie.posterUrl);
        }
      }
    });

    // Hovering the left arrow indicates intent to scroll back
    arrowLeft.addEventListener('mouseenter', () => {
      const slider = rowContainer.querySelector('.slider-container');
      if (!slider) return;

      const currentScroll = slider.scrollLeft;
      const { width: cardWidth, gap: cardGap } = virtualizer.getCardDimensions(rowData.isOriginal);
      const itemWidth = cardWidth + cardGap;

      // Index of first visible card
      const firstVisibleIndex = Math.floor(currentScroll / itemWidth);
      
      // Preload preceding 4 cards
      const endPreload = Math.max(0, firstVisibleIndex - 1);
      const startPreload = Math.max(0, endPreload - 4);

      for (let i = startPreload; i <= endPreload; i++) {
        const movie = rowData.movies[i];
        if (movie && movie.posterUrl) {
          this.preloadImage(movie.posterUrl);
        }
      }
    });
  }
}

// Global assets manager instance
const assetsManager = new AssetsManager();
