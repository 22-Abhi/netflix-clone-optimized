// Horizontal & Vertical Virtualization Algorithms for Netflix Clone

class Virtualizer {
  constructor() {
    this.monitoredRows = new Map(); // Store details for each active row
    this.domNodeCountDisplay = null;
    this.totalMoviesCountDisplay = null;
    this.virtualizationSavingDisplay = null;
  }

  // Set up performance stats displays
  setStatsDisplay(domNodeElement, totalMoviesElement, savingElement) {
    this.domNodeCountDisplay = domNodeElement;
    this.totalMoviesCountDisplay = totalMoviesElement;
    this.virtualizationSavingDisplay = savingElement;
    this.updateStats();
  }

  // Count active DOM nodes in rows and compare to total possible nodes
  updateStats() {
    if (!this.domNodeCountDisplay || !this.totalMoviesCountDisplay) return;

    let totalPossible = 0;
    let actualRendered = 0;

    this.monitoredRows.forEach(row => {
      totalPossible += row.movies.length;
      if (row.isInitialized) {
        // Count actual movie-card DOM elements inside
        const cards = row.container.querySelectorAll('.movie-card');
        actualRendered += cards.length;
      }
    });

    // Also count main elements
    const totalDOMNodes = document.querySelectorAll('*').length;

    this.domNodeCountDisplay.innerText = totalDOMNodes;
    this.totalMoviesCountDisplay.innerText = totalPossible;

    const savingPercentage = totalPossible > 0 
      ? Math.round((1 - (actualRendered / totalPossible)) * 100) 
      : 0;
    this.virtualizationSavingDisplay.innerText = `${savingPercentage}% Nodes Saved`;
  }

  /**
   * Vertical Lazy Loader
   * Uses IntersectionObserver to load rows only when they are close to entering the viewport
   */
  initVerticalLazyLoading() {
    const options = {
      root: null, // Viewport
      rootMargin: "200px 0px", // Load slightly before they enter the screen
      threshold: 0.01
    };

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const rowElement = entry.target;
          const rowId = rowElement.dataset.rowId;
          
          const rowData = this.monitoredRows.get(rowId);
          if (rowData && !rowData.isInitialized) {
            this.initializeRow(rowData);
            obs.unobserve(rowElement); // Stop observing once loaded
          }
        }
      });
    }, options);

    return observer;
  }

  /**
   * Registers a row for virtualization
   * @param {string} rowId - Unique row identifier
   * @param {HTMLElement} rowContainer - The movie-row outer DOM element
   * @param {Array} movies - Full array of movie data for this row
   * @param {boolean} isOriginal - Whether it is a Netflix Originals row (different dimensions)
   * @param {Function} cardRenderer - Callback function to render a single movie card HTML
   */
  registerRow(rowId, rowContainer, movies, isOriginal = false, cardRenderer) {
    this.monitoredRows.set(rowId, {
      id: rowId,
      container: rowContainer,
      movies: movies,
      isOriginal: isOriginal,
      cardRenderer: cardRenderer,
      isInitialized: false,
      scrollLeft: 0,
      renderedStart: -1,
      renderedEnd: -1
    });
  }

  /**
   * Builds the structure for a vertical row when it enters the viewport
   */
  initializeRow(rowData) {
    rowData.isInitialized = true;
    
    // Add the slide control HTML shell inside the row
    const titleText = rowData.container.dataset.title;
    const isOriginals = rowData.isOriginal;
    
    rowData.container.innerHTML = `
      <h2 class="movie-row-title">${titleText}</h2>
      <div class="slider-wrapper">
        <button class="slider-arrow slider-arrow-left" aria-label="Scroll Left">&#8249;</button>
        <div class="slider-container" id="slider-${rowData.id}">
          <div class="slider-virtual-spacer left-spacer" id="spacer-left-${rowData.id}"></div>
          <div class="slider-cards-wrapper" id="cards-wrapper-${rowData.id}" style="display: inline-block;"></div>
          <div class="slider-virtual-spacer right-spacer" id="spacer-right-${rowData.id}"></div>
        </div>
        <button class="slider-arrow slider-arrow-right" aria-label="Scroll Right">&#8250;</button>
      </div>
    `;

    const sliderContainer = rowData.container.querySelector('.slider-container');
    const arrowLeft = rowData.container.querySelector('.slider-arrow-left');
    const arrowRight = rowData.container.querySelector('.slider-arrow-right');

    // Attach scroll buttons action
    const cardDimensions = this.getCardDimensions(isOriginals);
    const scrollAmount = cardDimensions.width * 3;

    arrowLeft.addEventListener('click', () => {
      sliderContainer.scrollLeft -= scrollAmount;
    });

    arrowRight.addEventListener('click', () => {
      sliderContainer.scrollLeft += scrollAmount;
    });

    // Handle horizontal virtualization on scroll
    let ticking = false;
    sliderContainer.addEventListener('scroll', () => {
      rowData.scrollLeft = sliderContainer.scrollLeft;
      if (!ticking) {
        window.requestAnimationFrame(() => {
          this.virtualizeHorizontalScroll(rowData);
          ticking = false;
        });
        ticking = true;
      }
    });

    // Trigger initial rendering of visible items
    this.virtualizeHorizontalScroll(rowData);
    this.updateStats();
  }

  /**
   * Horizontal Virtual Scroll Algorithm (Windowing)
   * Only renders visible cards in the row's horizontal viewport.
   */
  virtualizeHorizontalScroll(rowData) {
    const sliderContainer = rowData.container.querySelector('.slider-container');
    if (!sliderContainer) return;

    const viewportWidth = sliderContainer.clientWidth;
    const scrollLeft = sliderContainer.scrollLeft;
    
    const { width: cardWidth, gap: cardGap } = this.getCardDimensions(rowData.isOriginal);
    const itemFullWidth = cardWidth + cardGap;
    const totalCount = rowData.movies.length;

    // 1. Calculate visible range indices based on scroll position
    let visibleStartIndex = Math.floor(scrollLeft / itemFullWidth);
    let visibleEndIndex = Math.ceil((scrollLeft + viewportWidth) / itemFullWidth);

    // 2. Add buffers on both sides to support smooth scrolling
    const buffer = 2;
    let startIdx = Math.max(0, visibleStartIndex - buffer);
    let endIdx = Math.min(totalCount - 1, visibleEndIndex + buffer);

    // 3. Skip updating if the rendered window remains the same (High-performance caching)
    if (startIdx === rowData.renderedStart && endIdx === rowData.renderedEnd) {
      return;
    }

    rowData.renderedStart = startIdx;
    rowData.renderedEnd = endIdx;

    // 4. Calculate spacer dimensions to preserve correct scrollbars and avoid layout shifts
    const leftSpacerWidth = startIdx * itemFullWidth;
    const rightSpacerWidth = Math.max(0, (totalCount - 1 - endIdx) * itemFullWidth);

    const leftSpacer = rowData.container.querySelector(`.left-spacer`);
    const rightSpacer = rowData.container.querySelector(`.right-spacer`);
    const cardsWrapper = rowData.container.querySelector(`.slider-cards-wrapper`);

    if (leftSpacer && rightSpacer && cardsWrapper) {
      // Set sizes on spacers
      leftSpacer.style.width = `${leftSpacerWidth}px`;
      rightSpacer.style.width = `${rightSpacerWidth}px`;

      // Render the visible subset of movie cards
      let html = '';
      for (let i = startIdx; i <= endIdx; i++) {
        html += rowData.cardRenderer(rowData.movies[i]);
      }
      cardsWrapper.innerHTML = html;

      // Update statistics
      this.updateStats();
    }
  }

  // Pre-configured dimensions to avoid DOM read layouts (reflows)
  getCardDimensions(isOriginal) {
    if (isOriginal) {
      return {
        width: 240, // Match --original-width
        height: 360, // Match --original-height
        gap: 8
      };
    } else {
      return {
        width: 220, // Match --card-width
        height: 124, // Match --card-height
        gap: 8
      };
    }
  }

  // Force re-virtualizing all rows (e.g. on window resize)
  handleResize() {
    this.monitoredRows.forEach(rowData => {
      if (rowData.isInitialized) {
        this.virtualizeHorizontalScroll(rowData);
      }
    });
    this.updateStats();
  }
}

// Global virtualizer instance
const virtualizer = new Virtualizer();

// Bind window resize to update viewport sizes
window.addEventListener('resize', () => {
  virtualizer.handleResize();
});
