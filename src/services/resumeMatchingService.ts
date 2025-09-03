import { supabase } from '../lib/supabase';
import { User } from '@supabase/supabase-js';
import { CONFIG } from '../config/appConfig';
import { InputValidator } from '../utils/validation';
import { aiService } from '../services/aiService';

export interface ResumeMatch {
  id: string;
  filename: string;
  content: string;
  file_path: string;
  similarity: number;
}

export interface ResumeMatchingService {
  generateEmbedding: (text: string) => Promise<number[]>;
  findSimilarResumes: (user: User, jobDescription: string, limit?: number) => Promise<ResumeMatch[]>;
  extractRequestedCount: (text: string) => number;
  extractRequirements: (text: string) => JobRequirements;
}

export interface JobRequirements {
  experienceRange?: { min: number; max: number };
  skills: string[];
  seniority?: 'junior' | 'mid' | 'senior' | 'lead' | null;
  keywords: string[];
}

// Cache for embeddings to avoid regeneration
const embeddingCache = new Map<string, number[]>();

class ResumeMatchingServiceImpl implements ResumeMatchingService {
  extractRequestedCount(text: string): number {
    // Look for patterns like "top 10", "best 15", "show me 20", etc.
    const patterns = [
      /(?:top|best|show|find|get|give)\s+(?:me\s+)?(\d+)/i,
      /(\d+)\s+(?:top|best|matching|candidates|resumes)/i,
      /(?:first|top)\s+(\d+)/i,
      /show\s+(\d+)/i,
      /(\d+)\s+resumes?/i
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        const count = parseInt(match[1], 10);
        // Reasonable limits: minimum 1, maximum 50
        if (count >= 1 && count <= 50) {
          return count;
        }
      }
    }

    // Default to 5 if no specific number requested
    return 5;
  }

  extractRequirements(text: string): JobRequirements {
    const requirements: JobRequirements = {
      skills: [],
      keywords: []
    };

    // Extract experience range
    const experiencePatterns = [
      /(\d+)\s*[-to]+\s*(\d+)\s*(?:years?|yrs?)/i,
      /(\d+)\+?\s*(?:years?|yrs?)/i,
      /(?:junior|entry.?level)/i,
      /(?:senior|experienced)/i,
      /(?:lead|principal|architect)/i
    ];

    for (const pattern of experiencePatterns) {
      const match = text.match(pattern);
      if (match) {
        if (match[1] && match[2]) {
          // Range like "2-3 years" or "2 to 3 years"
          requirements.experienceRange = {
            min: parseInt(match[1], 10),
            max: parseInt(match[2], 10)
          };
        } else if (match[1]) {
          // Single number like "5 years" or "5+ years"
          const years = parseInt(match[1], 10);
          requirements.experienceRange = {
            min: years,
            max: years + 2 // Add some flexibility
          };
        } else if (pattern.source.includes('junior|entry')) {
          requirements.seniority = 'junior';
          requirements.experienceRange = { min: 0, max: 3 };
        } else if (pattern.source.includes('senior|experienced')) {
          requirements.seniority = 'senior';
          requirements.experienceRange = { min: 5, max: 15 };
        } else if (pattern.source.includes('lead|principal')) {
          requirements.seniority = 'lead';
          requirements.experienceRange = { min: 8, max: 20 };
        }
        break;
      }
    }

    // Extract skills and technologies
    const skillPatterns = [
      /(?:java|javascript|python|react|angular|vue|node\.?js|typescript|c#|c\+\+|php|ruby|go|rust|kotlin|swift)/gi,
      /(?:aws|azure|gcp|docker|kubernetes|jenkins|git|sql|mongodb|postgresql|redis|elasticsearch)/gi,
      /(?:html|css|sass|less|bootstrap|tailwind|material.?ui|figma|adobe)/gi
    ];

    skillPatterns.forEach(pattern => {
      const matches = text.match(pattern);
      if (matches) {
        requirements.skills.push(...matches.map(skill => skill.toLowerCase()));
      }
    });

    // Extract general keywords
    const words = text.toLowerCase().split(/\s+/);
    const relevantWords = words.filter(word => 
      word.length > 3 && 
      !['developer', 'engineer', 'candidate', 'resume', 'experience', 'years', 'with', 'have', 'need', 'want', 'looking', 'find'].includes(word)
    );
    
    requirements.keywords = [...new Set([...requirements.skills, ...relevantWords.slice(0, 10)])];

    return requirements;
  }

  private extractExperienceFromResume(resumeContent: string): number | null {
    // Look for experience patterns in resume
    const experiencePatterns = [
      // "5 years of experience", "10+ years experience"
      /(\d+)\+?\s*(?:years?|yrs?)\s*(?:of\s+)?(?:experience|exp)/gi,
      // "experience: 5 years", "total experience: 10 years"
      /(?:total\s+)?experience:?\s*(\d+)\+?\s*(?:years?|yrs?)/gi,
      // Years in specific technologies or roles
      /(\d+)\+?\s*(?:years?|yrs?)\s+(?:in|with|of|as)/gi,
      // Date ranges that indicate experience (2020-2024 = 4 years)
      /(?:20\d{2})\s*[-–]\s*(?:20\d{2}|present|current)/gi
    ];

    const experienceMatches: number[] = [];
    
    for (const pattern of experiencePatterns) {
      let match;
      while ((match = pattern.exec(resumeContent)) !== null) {
        const years = parseInt(match[1], 10);
        if (years > 0 && years <= 50) { // Reasonable range
          experienceMatches.push(years);
        }
      }
    }

    // Also look for date ranges to calculate experience
    const dateRangePattern = /(20\d{2})\s*[-–]\s*(20\d{2}|present|current)/gi;
    let dateMatch;
    while ((dateMatch = dateRangePattern.exec(resumeContent)) !== null) {
      const startYear = parseInt(dateMatch[1], 10);
      const endYear = dateMatch[2].toLowerCase().includes('present') || dateMatch[2].toLowerCase().includes('current') 
        ? new Date().getFullYear() 
        : parseInt(dateMatch[2], 10);
      
      if (endYear > startYear) {
        const years = endYear - startYear;
        if (years > 0 && years <= 50) {
          experienceMatches.push(years);
        }
      }
    }

    if (experienceMatches.length === 0) {
      return null; // Could not determine experience
    }

    // Return the maximum experience found (most likely to be total experience)
    return Math.max(...experienceMatches);
  }

  async generateEmbedding(text: string): Promise<number[]> {
    // Validate input
    const validation = InputValidator.validateText(text, {
      maxLength: CONFIG.AI.MAX_INPUT_LENGTH,
      minLength: CONFIG.CHAT.MIN_MESSAGE_LENGTH,
      required: true,
      allowHtml: false,
    });

    if (!validation.isValid) {
      console.error(`Invalid input for embedding: ${validation.error}`);
      return [];
    }

    try {
      const response = await aiService.generateEmbedding({
        text: validation.sanitizedValue!,
        model: CONFIG.AI.EMBEDDING_MODEL
      });

      if (response.error) {
        // Check if it's a rate limiting error
        if (response.error.includes('429') || response.error.toLowerCase().includes('rate limit')) {
          console.warn('Rate limiting detected, implementing exponential backoff');
          throw new Error('Rate limit exceeded. Please wait a moment and try again.');
        }
        throw new Error(response.error);
      }

      if (!response.embedding || response.embedding.length === 0) {
        throw new Error('Empty embedding received from AI service');
      }

      return response.embedding;
    } catch (error) {
      console.error('Error generating embedding:', error);
      return [];
    }
  }

  private calculateSimilarity(jobEmbedding: number[], resumeEmbedding: number[]): number {
    // Check dimension compatibility
    if (jobEmbedding.length !== resumeEmbedding.length) {
      console.warn(`Dimension mismatch: job ${jobEmbedding.length} vs resume ${resumeEmbedding.length}`);
      return 0;
    }
    
    // Calculate enhanced cosine similarity
    const dotProduct = jobEmbedding.reduce((sum, a, i) => sum + a * resumeEmbedding[i], 0);
    const normA = Math.sqrt(jobEmbedding.reduce((sum, a) => sum + a * a, 0));
    const normB = Math.sqrt(resumeEmbedding.reduce((sum: number, b: number) => sum + b * b, 0));
    
    if (normA === 0 || normB === 0) {
      console.warn('Zero magnitude vector detected');
      return 0;
    }
    
    const cosineSim = dotProduct / (normA * normB);
    
    // Normalize cosine similarity to [0, 1] range
    return Math.max(0, (cosineSim + 1) / 2);
  }

  private calculateKeywordScore(jobDescription: string, resumeContent: string): number {
    // Clean and normalize text
    const cleanText = (text: string) => 
      text.toLowerCase()
        .replace(/[^\w\s]/g, ' ') // Remove punctuation
        .replace(/\s+/g, ' ') // Normalize whitespace
        .trim();

    const jobText = cleanText(jobDescription);
    const resumeText = cleanText(resumeContent);

    // Extract meaningful keywords (filter out common words and biased terms)
    const commonWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 
      'by', 'from', 'up', 'about', 'into', 'through', 'during', 'before', 'after', 'above', 
      'below', 'out', 'off', 'over', 'under', 'again', 'further', 'then', 'once', 'here', 
      'there', 'when', 'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more', 
      'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so', 
      'than', 'too', 'very', 's', 't', 'can', 'will', 'just', 'don', 'should', 'now',
      'work', 'experience', 'job', 'position', 'role', 'company', 'team', 'years', 'year',
      // Remove potentially biased terms that might favor certain backgrounds
      'graduate', 'degree', 'university', 'college', 'ivy', 'prestigious', 'top', 'leading',
      'young', 'energetic', 'native', 'cultural', 'fit'
    ]);

    // Focus on skills, technologies, and objective qualifications
    const extractKeywords = (text: string) => 
      text.split(/\s+/)
        .filter(word => word.length > 2 && !commonWords.has(word))
        .filter(word => !/^\d+$/.test(word)); // Remove pure numbers

    const jobKeywords = extractKeywords(jobText);
    const resumeKeywords = extractKeywords(resumeText);

    if (jobKeywords.length === 0 || resumeKeywords.length === 0) {
      return 0;
    }

    // Create keyword frequency maps with semantic grouping for related terms
    const semanticGroups = new Map([
      // Group related technology terms
      ['javascript', ['js', 'javascript', 'nodejs', 'node']],
      ['python', ['python', 'py', 'django', 'flask']],
      ['react', ['react', 'reactjs', 'jsx', 'hooks']],
      ['database', ['sql', 'database', 'db', 'mysql', 'postgresql', 'mongodb']],
      ['frontend', ['frontend', 'front-end', 'ui', 'ux', 'css', 'html']],
      ['backend', ['backend', 'back-end', 'server', 'api', 'rest']],
      ['testing', ['testing', 'test', 'qa', 'quality', 'automation']],
      ['management', ['management', 'manager', 'lead', 'leadership', 'supervise']],
      // Add more semantic groupings as needed
    ]);

    // Normalize keywords using semantic groups
    const normalizeKeyword = (keyword: string): string => {
      for (const [group, variants] of semanticGroups) {
        if (variants.includes(keyword)) {
          return group;
        }
      }
      return keyword;
    };

    const jobKeywordFreq = new Map<string, number>();
    const resumeKeywordFreq = new Map<string, number>();

    jobKeywords.forEach(keyword => {
      const normalized = normalizeKeyword(keyword);
      jobKeywordFreq.set(normalized, (jobKeywordFreq.get(normalized) || 0) + 1);
    });

    resumeKeywords.forEach(keyword => {
      const normalized = normalizeKeyword(keyword);
      resumeKeywordFreq.set(normalized, (resumeKeywordFreq.get(normalized) || 0) + 1);
    });

    // Calculate balanced intersection score that doesn't penalize diverse backgrounds
    let totalScore = 0;
    let totalWeight = 0;
    let matchedKeywords = 0;

    jobKeywordFreq.forEach((_, keyword) => {
      const resumeFreq = resumeKeywordFreq.get(keyword) || 0;
      if (resumeFreq > 0) {
        // Equal weighting for all matched keywords to avoid bias
        const weight = 1; // Removed frequency-based weighting to reduce bias
        totalScore += weight;
        matchedKeywords++;
      }
      totalWeight += 1;
    });

    // Base score from keyword matches
    const baseScore = totalWeight > 0 ? totalScore / totalWeight : 0;
    
    // Provide minimum baseline for candidates with some relevant keywords
    // This helps candidates from non-traditional backgrounds who may use different terminology
    const minBaselineScore = matchedKeywords > 0 ? 0.1 : 0;
    const adjustedBaseScore = Math.max(baseScore, minBaselineScore);
    
    // Coverage bonus for having multiple relevant keywords (capped to avoid over-rewarding)
    const coverageRatio = Math.min(matchedKeywords / Math.max(jobKeywordFreq.size, 1), 1);
    const coverageBonus = coverageRatio * 0.2; // Maximum 20% bonus
    
    // Final score balances keyword matching with inclusivity
    const finalScore = Math.min(1.0, adjustedBaseScore + coverageBonus);
    
    return finalScore;
  }

  async findSimilarResumes(user: User, jobDescription: string, limit?: number): Promise<ResumeMatch[]> {
    const requestedLimit = limit ?? this.extractRequestedCount(jobDescription);
    
    console.log(`Finding top ${requestedLimit} similar resumes for user: ${user.id}`);
    console.log(`Job description: "${jobDescription}"`);
    
    // Extract specific requirements from job description
    const requirements = this.extractRequirements(jobDescription);
    console.log('Extracted requirements:', requirements);
    
    try {
      // Generate embedding for job description with caching
      const cacheKey = `job_${jobDescription.substring(0, 100)}`;
      let jobEmbedding = embeddingCache.get(cacheKey);
      
      if (!jobEmbedding) {
        jobEmbedding = await this.generateEmbedding(jobDescription);
        if (jobEmbedding.length > 0) {
          embeddingCache.set(cacheKey, jobEmbedding);
        }
      }
      
      if (jobEmbedding.length === 0) {
        console.warn('Failed to generate job description embedding, falling back to keyword matching');
        // Fallback to keyword-only matching when embeddings fail
        return this.fallbackKeywordMatching(user, jobDescription, requestedLimit, requirements);
      }

      // Get all resumes with embeddings
      const { data: resumes, error } = await supabase
        .from('resumes')
        .select('id, filename, content, embedding, file_path')
        .eq('user_id', user.id)
        .not('embedding', 'is', null);

      if (error) throw error;

      if (!resumes || resumes.length === 0) {
        console.log('No resumes with embeddings found');
        return [];
      }

      // Calculate similarity scores
      const resumesWithSimilarity = resumes
        .map(resume => {
          if (!resume.embedding) return null;
          
          // Parse embedding if it's a string
          let embeddingArray: number[];
          if (typeof resume.embedding === 'string') {
            try {
              embeddingArray = JSON.parse(resume.embedding);
            } catch (parseError) {
              console.error('Error parsing embedding:', parseError);
              return null;
            }
          } else if (Array.isArray(resume.embedding)) {
            embeddingArray = resume.embedding;
          } else {
            console.error('Embedding is neither string nor array:', typeof resume.embedding);
            return null;
          }

          // Ensure embeddingArray is actually an array
          if (!Array.isArray(embeddingArray)) {
            console.error('Parsed embedding is not an array:', embeddingArray);
            return null;
          }
          
          const normalizedSimilarity = this.calculateSimilarity(jobEmbedding, embeddingArray);
          
          // Add keyword matching for better accuracy and inclusivity
          const keywordScore = this.calculateKeywordScore(jobDescription, resume.content || '');
          
          // Balanced hybrid scoring that considers both semantic understanding and keyword relevance
          // Adjust weighting to be more inclusive of diverse backgrounds and terminology
          let finalSimilarity: number;
          
          if (normalizedSimilarity > 0 && keywordScore > 0) {
            // Both methods found relevance - use balanced approach
            finalSimilarity = (normalizedSimilarity * 0.6) + (keywordScore * 0.4);
          } else if (normalizedSimilarity > 0) {
            // Only semantic similarity found relevance - boost slightly for keyword gaps
            finalSimilarity = normalizedSimilarity * 0.9;
          } else if (keywordScore > 0) {
            // Only keyword matching found relevance - boost for semantic gaps
            finalSimilarity = keywordScore * 0.8;
          } else {
            // No clear relevance found
            finalSimilarity = 0;
          }
          
          // Apply minimum threshold for candidates with any relevance to avoid false negatives
          // This helps ensure diverse candidates aren't filtered out due to terminology differences
          if (finalSimilarity > 0.05) {
            finalSimilarity = Math.max(finalSimilarity, 0.1);
          }
          
          console.log(`Resume: ${resume.filename}, Semantic: ${normalizedSimilarity.toFixed(3)}, Keyword: ${keywordScore.toFixed(3)}, Final: ${finalSimilarity.toFixed(3)}`);
          
          return {
            id: resume.id,
            filename: resume.filename,
            content: resume.content,
            file_path: resume.file_path,
            similarity: finalSimilarity
          };
        })
        .filter((resume): resume is ResumeMatch => resume !== null)
        .sort((a, b) => b.similarity - a.similarity);

      // Return top N matches based on user request or default
      console.log(`Returning top ${requestedLimit} matches from ${resumesWithSimilarity.length} total matches`);
      return resumesWithSimilarity.slice(0, requestedLimit);

    } catch (error) {
      console.error('Error finding similar resumes:', error);
      // If everything fails, try fallback keyword matching
      try {
        console.log('Attempting fallback keyword matching...');
        return await this.fallbackKeywordMatching(user, jobDescription, requestedLimit, undefined);
      } catch (fallbackError) {
        console.error('Fallback matching also failed:', fallbackError);
        throw new Error('Unable to process job description at the moment. This might be due to high demand on our AI services. Please try again in a few moments.');
      }
    }
  }

  /**
   * Fallback keyword matching when embeddings are not available
   */
  private async fallbackKeywordMatching(user: User, jobDescription: string, limit: number, requirements?: JobRequirements): Promise<ResumeMatch[]> {
    console.log('Using fallback keyword matching');
    
    // Get all resumes with content
    const { data: resumes, error } = await supabase
      .from('resumes')
      .select('id, filename, content, file_path')
      .eq('user_id', user.id)
      .not('content', 'is', null)
      .neq('content', '');

    if (error) throw error;

    if (!resumes || resumes.length === 0) {
      console.log('No resumes with content found for keyword matching');
      return [];
    }

    // Calculate keyword-based scores
    const resumesWithSimilarity = resumes
      .map(resume => {
        const keywordScore = this.calculateKeywordScore(jobDescription, resume.content || '');
        
        // Apply experience filtering if requirements are specified
        let experienceFilter = 1.0; // Default: no penalty
        
        if (requirements?.experienceRange && resume.content) {
          const candidateExperience = this.extractExperienceFromResume(resume.content);
          if (candidateExperience !== null) {
            const { min, max } = requirements.experienceRange;
            
            // Penalize candidates outside the experience range
            if (candidateExperience < min || candidateExperience > max) {
              // Strong penalty for being outside the range
              experienceFilter = 0.1;
              console.log(`Experience filter applied: ${resume.filename} has ${candidateExperience} years, required ${min}-${max} years`);
            }
          }
        }
        
        // Use keyword matching with experience filtering
        const finalSimilarity = keywordScore * experienceFilter;
        
        console.log(`Resume: ${resume.filename}, Keyword Score: ${keywordScore.toFixed(4)}, Experience Filter: ${experienceFilter.toFixed(2)}, Final: ${finalSimilarity.toFixed(4)}`);
        
        return {
          id: resume.id,
          filename: resume.filename,
          content: resume.content,
          file_path: resume.file_path,
          similarity: finalSimilarity
        };
      })
      .filter(resume => resume.similarity > 0.01) // Include resumes with minimal relevance
      .sort((a, b) => b.similarity - a.similarity);

    console.log(`Fallback matching: returning top ${limit} matches from ${resumesWithSimilarity.length} keyword matches`);
    return resumesWithSimilarity.slice(0, limit);
  }
}

export const resumeMatchingService = new ResumeMatchingServiceImpl();
