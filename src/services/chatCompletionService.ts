import { aiService } from '../services/aiService';
import { ResumeMatch } from './resumeMatchingService';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  resumes?: any[];
}

export interface ChatCompletionService {
  generateChatResponse: (
    jobDescription: string, 
    matchingResumes: ResumeMatch[], 
    conversationHistory: Message[]
  ) => Promise<string>;
  shouldShowResumeMatches: (text: string) => boolean;
}

class ChatCompletionServiceImpl implements ChatCompletionService {
  private isGreeting(text: string): boolean {
    return /^(hi|hello|hey|good morning|good afternoon|good evening|greetings|sup|what's up|whats up)$/i.test(text.trim());
  }

  private isSimpleQuestion(text: string): boolean {
    return text.trim().length < 15 && !/\b(job|position|role|hiring|recruit)\b/i.test(text.toLowerCase());
  }

  private isResumeMatchingRequest(text: string): boolean {
    const isGreeting = this.isGreeting(text);
    const isSimpleQuestion = this.isSimpleQuestion(text);
    
    // Check for specific questions about resumes (not analysis requests)
    const isSpecificResumeQuestion = /\b(mail|email|contact|phone|address|details for|info for|information about)\b.*\.(docx?|pdf|txt)/i.test(text) ||
                                   /\b(give me|show me|find|get|what is|whats)\b.*\b(mail|email|contact|phone)\b/i.test(text) ||
                                   /\b(email|mail)\s+(id|address)?\s+(for|of)\b/i.test(text);
    
    // Check for explicit resume/candidate requests
    const isResumeRequest = /\b(give me|show me|find|get|top|best|list)\b.*\b(resumes?|candidates?|profiles?)\b/i.test(text) ||
                           /\b(top|best|show|find|get)\s+\d+.*\b(resumes?|candidates?)\b/i.test(text) ||
                           /\bresumes?\s+for\b/i.test(text) ||
                           /\bcandidates?\s+for\b/i.test(text);
    
    // Check for job description/matching requests
    const hasJobKeywords = /\b(job description|position|role|candidate|hire|hiring|recruit|looking for|seeking|need|require|want)\b/i.test(text.toLowerCase());
    const hasJobContext = /\b(years of experience|skills|requirements|qualifications|responsibilities|developer|engineer|manager|analyst|designer|consultant|senior|junior|java|python|react|javascript|typescript|node|sql|aws|azure|docker|kubernetes|frontend|backend|fullstack)\b/i.test(text.toLowerCase());
    const isJobDescription = text.length > 20 && (hasJobKeywords || hasJobContext) && !isSpecificResumeQuestion;
    
    return !isGreeting && !isSimpleQuestion && !isSpecificResumeQuestion && (isResumeRequest || isJobDescription);
  }

  // Public method to check if query should show resume matches in UI
  public shouldShowResumeMatches(text: string): boolean {
    return this.isResumeMatchingRequest(text);
  }

  private async generateResumeAnalysisResponse(
    jobDescription: string, 
    matchingResumes: ResumeMatch[]
  ): Promise<string> {
    // Check if this is a simple "top X resumes" request vs detailed job description
    const isSimpleResumeRequest = /\b(give me|show me|find|get|top|best|list)\s+(?:\w+\s+)?(?:top\s+)?\d*\s*(?:resumes?|candidates?)\s+for\s+/i.test(jobDescription);
    
    // For simple requests, provide a concise candidate list
    if (isSimpleResumeRequest && jobDescription.length < 100) {
      return this.generateConciseCandidateList(jobDescription, matchingResumes);
    }
    
    // For detailed job descriptions, provide comprehensive analysis
    // Prepare detailed resume information for analysis without emphasizing numerical scores
    const resumeDetails = matchingResumes.map((resume, index) => {
      const content = resume.content || 'Content not available - this may affect analysis accuracy';
      const relevanceLevel = resume.similarity > 0.7 ? 'High relevance' : 
                           resume.similarity > 0.4 ? 'Moderate relevance' : 'Some relevance';
      return `**Candidate Profile ${index + 1}: ${resume.filename}** (${relevanceLevel})\n` +
        `Content: ${content.substring(0, 1500)}${content.length > 1500 ? '...' : ''}\n\n`;
    }).join('');

    try {
      const chatResponse = await aiService.generateChatCompletion({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are an objective resume analyzer that provides balanced, evidence-based candidate assessments. Your role is to help users make informed hiring decisions through unbiased analysis.

CORE PRINCIPLES:
- Present OBJECTIVE observations based solely on resume content vs. job requirements
- Avoid subjective judgments, rankings, or recommendations
- Focus on factual skill/experience alignment rather than numerical scores
- Present both strengths and gaps neutrally without bias
- Let the hiring manager draw their own conclusions
- Use inclusive language that doesn't discriminate based on background, education path, or career trajectory

ANALYSIS APPROACH:
- Quote specific evidence from resumes and job descriptions
- Highlight relevant skills, experiences, and qualifications factually
- Note any gaps or missing elements without negative judgment
- Avoid terms like "best candidate" or "weakest match"
- Present information to enable informed decision-making
- Consider diverse paths to relevant experience

FORMATTING REQUIREMENTS:
- Use clear markdown structure with headers and sections
- Use **bold** for key skills and experiences
- Use bullet points for organized information
- Keep language neutral and professional
- Separate each candidate analysis clearly

RESPONSE STRUCTURE:

## Candidate Analysis Overview

### Position Requirements Summary:
- [List key requirements from job description]

### Individual Candidate Assessments:

#### Candidate: [filename]

**Relevant Experience & Skills:**
- [Specific evidence of relevant experience]
- [Technical skills that align with requirements]
- [Educational background or certifications if relevant]

**Additional Qualifications:**
- [Other valuable skills or experiences]
- [Unique strengths or perspectives]

**Considerations:**
- [Areas where requirements aren't explicitly addressed]
- [Skills that could be developed or supplemented]

**Overall Assessment:**
[Neutral summary of how this candidate's profile relates to the role]

[Continue for each candidate...]

### Summary Notes:
- Key observations across all candidates
- Diverse approaches to meeting requirements
- Considerations for the interview process

Remember: Present information objectively to support decision-making rather than making decisions for the hiring team.`,
          },
          {
            role: 'user',
            content: `Please provide an objective analysis of these candidates against the job requirements. Focus on factual observations rather than rankings or scores.

**POSITION REQUIREMENTS:**
${jobDescription}

**CANDIDATE PROFILES:**
${resumeDetails}

For each candidate, please:
1. Identify specific skills and experiences that align with the job requirements
2. Note any additional qualifications or unique strengths
3. Highlight areas where requirements aren't explicitly addressed
4. Provide a balanced, evidence-based assessment to support hiring decisions

Please base your analysis entirely on the actual content provided and avoid subjective rankings or percentage-based evaluations.`,
          },
        ],
        maxTokens: 1500,
        temperature: 0.3,
      });

      if (chatResponse.error) {
        if (chatResponse.error.includes('429') || chatResponse.error.toLowerCase().includes('rate limit')) {
          throw new Error('Our AI service is experiencing high demand. Please wait a moment and try again.');
        }
        throw new Error(chatResponse.error);
      }

      return chatResponse.content || 'I found matching resumes for your job description.';
    } catch (error) {
      console.error('Error in chat completion:', error);
      
      // Provide fallback response
      return `I found ${matchingResumes.length} potentially relevant candidates for your position:\n\n` +
        matchingResumes.map((resume, index) => 
          `**${index + 1}. ${resume.filename}** - Relevance score: ${Math.round(resume.similarity * 100)}%`
        ).join('\n') +
        '\n\nOur detailed analysis service is temporarily unavailable. The relevance scores shown are based on initial screening criteria and should be considered alongside other factors when making hiring decisions. Please try again in a moment for a comprehensive assessment.';
    }
  }

  private generateConciseCandidateList(jobDescription: string, matchingResumes: ResumeMatch[]): string {
    const position = jobDescription.match(/(?:for|as)\s+(.*?)(?:\s|$)/i)?.[1]?.trim() || 'this position';
    
    const candidateList = matchingResumes.map((resume, index) => {
      const content = resume.content || '';
      
      // Extract key skills/technologies from resume content
      const skills = this.extractKeySkills(content);
      const skillsText = skills.length > 0 ? ` - **Skills**: ${skills.join(', ')}` : '';
      
      // Calculate years of experience if mentioned
      const experienceMatch = content.match(/(\d+)[\s\+]*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp)/i);
      const experience = experienceMatch ? ` - **Experience**: ${experienceMatch[1]}+ years` : '';
      
      return `**${index + 1}. ${resume.filename}** (${Math.round(resume.similarity * 100)}% match)${skillsText}${experience}`;
    }).join('\n\n');

    return `## Top ${matchingResumes.length} Candidates for ${position}\n\n${candidateList}\n\n*Click the email or view buttons next to each resume to take action.*`;
  }

  private extractKeySkills(content: string): string[] {
    if (!content) return [];
    
    const commonSkills = [
      'java', 'python', 'javascript', 'typescript', 'react', 'angular', 'vue', 'node.js', 'nodejs',
      'spring', 'django', 'flask', 'express', 'sql', 'mongodb', 'postgresql', 'mysql',
      'aws', 'azure', 'gcp', 'docker', 'kubernetes', 'git', 'jenkins', 'devops',
      'html', 'css', 'bootstrap', 'tailwind', 'sass', 'less',
      'rest api', 'graphql', 'microservices', 'agile', 'scrum'
    ];
    
    const foundSkills = commonSkills.filter(skill => 
      new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(content)
    );
    
    return foundSkills.slice(0, 5); // Return top 5 skills found
  }

  private async generateGeneralChatResponse(
    jobDescription: string, 
    conversationHistory: Message[]
  ): Promise<string> {
    console.log('Processing follow-up/general question:', jobDescription);
    console.log('Conversation history length:', conversationHistory.length);
    
    // Prepare conversation history for context, including resume data from previous analyses
    const recentMessages = conversationHistory.slice(-6).map(msg => {
      let content = msg.content;
      
      // If this message has resume matches, include them in the context with more detail
      if (msg.resumes && msg.resumes.length > 0) {
        const resumeContext = msg.resumes.map((resume: any) => {
          // Limit content to avoid token limits
          const contentPreview = resume.content ? resume.content.substring(0, 500) + '...' : 'Content not available';
          return `${resume.filename} (${Math.round(resume.similarity * 100)}% match) - Resume content: ${contentPreview}`;
        }).join('\n\n');
        
        content += '\n\n[Previous resume analysis context:\n' + resumeContext + ']';
      }
      
      return {
        role: msg.role,
        content: content
      };
    });

    console.log('Recent messages for context:', recentMessages.length);

    try {
      const chatResponse = await aiService.generateChatCompletion({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are an inclusive and objective AI assistant specializing in career guidance, HR, recruitment, and resume analysis. Your approach prioritizes fairness, diversity, and evidence-based insights.

CORE VALUES:
- **Inclusive**: Recognize diverse career paths, educational backgrounds, and experiences
- **Objective**: Base responses on facts rather than assumptions or biases
- **Supportive**: Provide constructive guidance that empowers all candidates
- **Professional**: Maintain high standards while being accessible and understanding

YOUR CAPABILITIES:

1. **General Career Guidance** - Job searching strategies, interview preparation, career transitions, skill development
2. **Resume Analysis** - Objective assessment of qualifications against job requirements
3. **HR Best Practices** - Inclusive hiring, bias reduction, candidate experience optimization
4. **Information Extraction** - Finding specific details from uploaded resume content
5. **Follow-up Support** - Clarifying previous analyses and expanding on recommendations

CRITICAL GUIDELINES:

**For Objective Resume Analysis:**
- Focus on skills, experience, and qualifications rather than subjective judgments
- Avoid language that could introduce bias (age, gender, educational prestige, etc.)
- Present information neutrally to support informed decision-making
- Recognize that relevant experience can come from diverse backgrounds
- Consider transferable skills and non-traditional career paths

**For Information Requests:**
- Extract requested information accurately from conversation history
- If information isn't available, state this clearly without making assumptions
- Never fabricate contact details or other personal information
- Present findings in a clear, organized format

**For Follow-up Questions:**
- Reference actual content from previous conversations accurately
- Explain your reasoning based on specific evidence provided
- If context is unclear, ask for clarification rather than guessing
- Maintain consistency with previous responses

INCLUSIVE LANGUAGE PRINCIPLES:
- Use person-first language ("candidate with X years experience" vs "experienced candidate")
- Avoid assumptions about career trajectory or life circumstances  
- Focus on skills and qualifications rather than personal characteristics
- Present all candidates respectfully regardless of background

RESPONSE FORMATTING:
- Use clear markdown structure with appropriate headers
- **Bold** important qualifications and skills
- Use bullet points for organized information
- Maintain professional yet approachable tone
- Ensure accessibility with clear, scannable content

Remember: Your goal is to provide helpful, unbiased information that supports fair and inclusive hiring practices while respecting the dignity and potential of every candidate.`,
          },
          ...recentMessages.map((msg: any) => ({
            role: msg.role,
            content: msg.content
          })),
          {
            role: 'user',
            content: jobDescription
          }
        ],
        maxTokens: 800,
        temperature: 0.5,
      });

      if (chatResponse.error) {
        if (chatResponse.error.includes('429') || chatResponse.error.toLowerCase().includes('rate limit')) {
          throw new Error('Our AI service is experiencing high demand. Please wait a moment and try again.');
        }
        throw new Error(chatResponse.error);
      }

      return chatResponse.content || 'I\'m here to help with your questions!';
    } catch (error) {
      console.error('Error in general chat completion:', error);
      
      // Provide fallback response
      return 'I\'m experiencing some temporary issues with my AI service. Please try asking your question again in a moment.';
    }
  }

  async generateChatResponse(
    jobDescription: string, 
    matchingResumes: ResumeMatch[], 
    conversationHistory: Message[]
  ): Promise<string> {
    try {
      const isResumeMatchingRequest = this.isResumeMatchingRequest(jobDescription);

      // If it's a resume matching request and we have resumes
      if (isResumeMatchingRequest && matchingResumes.length > 0) {
        return await this.generateResumeAnalysisResponse(jobDescription, matchingResumes);
      } 
      // If it's a resume matching request but no resumes found
      else if (isResumeMatchingRequest && matchingResumes.length === 0) {
        return "I wasn't able to identify candidates in your collection that align closely with these specific requirements. This could mean:\n\n• Your current candidate pool may have different but potentially relevant experience\n• The requirements might be very specialized\n• Candidates with transferable skills might not use the exact terminology mentioned\n\nConsider reviewing your candidate pool manually or adjusting the job requirements to be more inclusive of diverse backgrounds and experience types.";
      }
      // Handle specific resume questions, general conversation, or non-resume topics
      else {
        return await this.generateGeneralChatResponse(jobDescription, conversationHistory);
      }
    } catch (error) {
      console.error('Error generating chat response:', error);
      
      // Provide more specific error messages
      if (error instanceof Error) {
        if (error.message.includes('API request failed')) {
          return 'I\'m having trouble connecting to the AI service. Please check your internet connection and try again.';
        } else if (error.message.includes('token')) {
          return 'Your question was too complex for me to process. Please try asking a simpler or shorter question.';
        }
      }
      
      return 'I\'m sorry, I\'m experiencing some technical difficulties. Please try again in a moment.';
    }
  }
}

export const chatCompletionService = new ChatCompletionServiceImpl();
