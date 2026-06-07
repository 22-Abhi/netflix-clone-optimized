// Client-Side Personalized Recommender Engine (Jaccard Similarity Algorithm)

class RecommenderEngine {
  constructor(database) {
    this.database = database;
    this.storageKeyHistory = "netflix_clone_watch_history";
    this.storageKeyLikes = "netflix_clone_likes";
  }

  // Retrieve user watch history from localStorage
  getWatchHistory() {
    try {
      const data = localStorage.getItem(this.storageKeyHistory);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  }

  // Add a movie to watch history
  addToWatchHistory(movieId) {
    let history = this.getWatchHistory();
    // Remove if already exists, then prepend to make it most recent
    history = history.filter(id => id !== movieId);
    history.unshift(movieId);
    // Limit history to 20 items
    if (history.length > 20) history.pop();
    localStorage.setItem(this.storageKeyHistory, JSON.stringify(history));
  }

  // Retrieve user liked movies
  getLikes() {
    try {
      const data = localStorage.getItem(this.storageKeyLikes);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  }

  // Toggle like status
  toggleLike(movieId) {
    let likes = this.getLikes();
    const index = likes.indexOf(movieId);
    let liked = false;
    if (index === -1) {
      likes.push(movieId);
      liked = true;
    } else {
      likes.splice(index, 1);
    }
    localStorage.setItem(this.storageKeyLikes, JSON.stringify(likes));
    return liked;
  }

  /**
   * Calculates the Jaccard Similarity coefficient between two sets
   * J(A, B) = |A ∩ B| / |A ∪ B|
   */
  calculateJaccardSimilarity(arrA, arrB) {
    if (!arrA || !arrB || arrA.length === 0 || arrB.length === 0) return 0;
    
    const setA = new Set(arrA.map(s => s.toLowerCase()));
    const setB = new Set(arrB.map(s => s.toLowerCase()));
    
    const intersection = new Set([...setA].filter(x => setB.has(x)));
    const union = new Set([...setA, ...setB]);
    
    return intersection.size / union.size;
  }

  /**
   * Computes content-based similarity score between two movies
   * Weighted formula: 40% Genres + 45% Tags + 15% Cast members
   */
  getSimilarityScore(movieA, movieB) {
    if (movieA.id === movieB.id) return 0;

    const genreSimilarity = this.calculateJaccardSimilarity(movieA.genres, movieB.genres);
    const tagSimilarity = this.calculateJaccardSimilarity(movieA.tags, movieB.tags);
    const castSimilarity = this.calculateJaccardSimilarity(movieA.cast, movieB.cast);

    // Weighted average
    const finalScore = (genreSimilarity * 0.40) + (tagSimilarity * 0.45) + (castSimilarity * 0.15);
    return finalScore;
  }

  /**
   * Recommendations for 'More Like This' in the movie details modal
   * Returns top matching movies sorted by similarity score
   */
  getSimilarMovies(targetMovie, limit = 6) {
    return this.database
      .filter(m => m.id !== targetMovie.id)
      .map(movie => {
        const score = this.getSimilarityScore(targetMovie, movie);
        // Map to a realistic match percentage (base score + small scaling)
        const matchBoost = Math.round(score * 30);
        return {
          movie,
          score,
          matchPercentage: Math.min(99, Math.max(65, movie.matchPercentage + matchBoost))
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(item => ({
        ...item.movie,
        matchPercentage: item.matchPercentage // Override default with dynamic match score
      }));
  }

  /**
   * Recommendations for the Personalized 'Top Picks for You' Row
   * Generates a User Profile Vector based on watch history and likes,
   * then computes similarity of other movies to the user profile
   */
  getPersonalizedRecommendations(limit = 10) {
    const watchHistoryIds = this.getWatchHistory();
    const likeIds = this.getLikes();

    // 1. If user has no activity, return top rated movies
    if (watchHistoryIds.length === 0 && likeIds.length === 0) {
      return [...this.database]
        .sort((a, b) => b.matchPercentage - a.matchPercentage)
        .slice(0, limit);
    }

    // Combine interaction history (likes have double weight)
    const profileSeeds = [];
    watchHistoryIds.forEach(id => {
      const movie = this.database.find(m => m.id === id);
      if (movie) profileSeeds.push({ movie, weight: 1 });
    });
    
    likeIds.forEach(id => {
      const movie = this.database.find(m => m.id === id);
      if (movie) {
        // Boost weight if they liked it
        const existing = profileSeeds.find(s => s.movie.id === id);
        if (existing) {
          existing.weight += 2;
        } else {
          profileSeeds.push({ movie, weight: 2 });
        }
      }
    });

    // 2. Build aggregated User Profile tags and genres weighted maps
    const userGenresMap = {};
    const userTagsMap = {};

    profileSeeds.forEach(seed => {
      seed.movie.genres.forEach(g => {
        userGenresMap[g] = (userGenresMap[g] || 0) + seed.weight;
      });
      seed.movie.tags.forEach(t => {
        userTagsMap[t] = (userTagsMap[t] || 0) + seed.weight;
      });
    });

    // Find top interests (e.g., list of genres/tags with highest weights)
    const userTopGenres = Object.keys(userGenresMap).sort((a, b) => userGenresMap[b] - userGenresMap[a]);
    const userTopTags = Object.keys(userTagsMap).sort((a, b) => userTagsMap[b] - userTagsMap[a]);

    // 3. Score all unseen movies against this profile vector
    const watchedSet = new Set(watchHistoryIds);

    return this.database
      .filter(movie => !watchedSet.has(movie.id)) // Recommend new things
      .map(movie => {
        // Genre matching (Jaccard similarity to user's top genres)
        const genreScore = this.calculateJaccardSimilarity(movie.genres, userTopGenres);
        // Tag matching (Jaccard similarity to user's top tags)
        const tagScore = this.calculateJaccardSimilarity(movie.tags, userTopTags);
        
        const score = (genreScore * 0.5) + (tagScore * 0.5);
        return { movie, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(item => item.movie);
  }
}
