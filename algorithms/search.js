// Debounced Fuzzy Search Algorithm (Levenshtein Distance & Relevance Scoring)

class SearchEngine {
  constructor(database) {
    this.database = database;
  }

  /**
   * Computes the Levenshtein Distance (minimum edit operations) between two strings
   */
  levenshteinDistance(str1, str2) {
    const s1 = str1.toLowerCase();
    const s2 = str2.toLowerCase();

    const m = s1.length;
    const n = s2.length;
    
    // Allocate matrix
    const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

    // Initialize base cases
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    // Populate matrix
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        if (s1[i - 1] === s2[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1]; // No operation needed
        } else {
          dp[i][j] = Math.min(
            dp[i - 1][j] + 1,    // Deletion
            dp[i][j - 1] + 1,    // Insertion
            dp[i - 1][j - 1] + 1 // Substitution
          );
        }
      }
    }
    
    return dp[m][n];
  }

  isFuzzyMatch(searchWord, targetWord) {
    if (targetWord.includes(searchWord)) return true;
    
    // Calculate distance for words that are long enough
    if (searchWord.length >= 3) {
      const distance = this.levenshteinDistance(searchWord, targetWord);
      const maxLen = Math.max(searchWord.length, targetWord.length);
      const similarity = 1 - (distance / maxLen);
      // 60% similarity threshold (allows minor typos like 'odysy' to match 'odyssey')
      return similarity >= 0.6;
    }
    return false;
  }

  /**
   * Searches the database for matching movies using relevance scoring
   */
  search(query) {
    const cleanedQuery = query.trim().toLowerCase();
    if (!cleanedQuery) return [];

    const queryWords = cleanedQuery.split(/\s+/);

    return this.database
      .map(movie => {
        let score = 0;
        let matchesQuery = false;

        // Check each word in the user's query
        queryWords.forEach(qWord => {
          let wordMatched = false;

          // 1. Title Match (High Priority)
          const titleWords = movie.title.toLowerCase().split(/\s+/);
          titleWords.forEach(tWord => {
            if (this.isFuzzyMatch(qWord, tWord)) {
              score += 15;
              if (tWord.startsWith(qWord)) score += 5; // Extra boost for prefix match
              wordMatched = true;
            }
          });

          // Full title substring match
          if (movie.title.toLowerCase().includes(cleanedQuery)) {
            score += 30;
            wordMatched = true;
          }

          // 2. Genres Match (Medium Priority)
          movie.genres.forEach(g => {
            const gWord = g.toLowerCase();
            if (this.isFuzzyMatch(qWord, gWord)) {
              score += 10;
              wordMatched = true;
            }
          });

          // 3. Cast Match (Medium Priority)
          movie.cast.forEach(actor => {
            const actorWords = actor.toLowerCase().split(/\s+/);
            actorWords.forEach(aWord => {
              if (this.isFuzzyMatch(qWord, aWord)) {
                score += 8;
                wordMatched = true;
              }
            });
          });

          // 4. Tags Match (Low-Medium Priority)
          movie.tags.forEach(tag => {
            if (this.isFuzzyMatch(qWord, tag.toLowerCase())) {
              score += 5;
              wordMatched = true;
            }
          });

          // 5. Description Match (Lowest Priority)
          const descWords = movie.description.toLowerCase().split(/\s+/);
          // Only check first 15 words of description to optimize speed
          const descSample = descWords.slice(0, 15);
          descSample.forEach(dWord => {
            // Remove punctuation
            const cleanDWord = dWord.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g,"");
            if (cleanDWord && this.isFuzzyMatch(qWord, cleanDWord)) {
              score += 2;
              wordMatched = true;
            }
          });

          if (wordMatched) {
            matchesQuery = true;
          }
        });

        return { movie, score, matchesQuery };
      })
      .filter(result => result.matchesQuery && result.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(result => result.movie);
  }

  /**
   * Debouncer helper function
   * Limits how often a function can run during consecutive calls
   */
  debounce(func, delay) {
    let timeoutId;
    return (...args) => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        func.apply(this, args);
      }, delay);
    };
  }
}
