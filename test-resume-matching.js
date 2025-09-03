// Quick test to verify resume matching detection logic
// You can run this in browser console to test the logic

function testResumeMatchingDetection() {
  // Simulate the detection logic from chatCompletionService.ts
  
  function isGreeting(text) {
    return /^(hi|hello|hey|good morning|good afternoon|good evening|greetings|sup|what's up|whats up)$/i.test(text.trim());
  }

  function isSimpleQuestion(text) {
    return text.trim().length < 15 && !/\b(job|position|role|hiring|recruit)\b/i.test(text.toLowerCase());
  }

  function isResumeMatchingRequest(text) {
    const isGreetingTest = isGreeting(text);
    const isSimpleQuestionTest = isSimpleQuestion(text);
    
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
    
    return !isGreetingTest && !isSimpleQuestionTest && !isSpecificResumeQuestion && (isResumeRequest || isJobDescription);
  }

  // Test cases
  const testCases = [
    { text: "give me top 5 resumes for java developer", expected: true },
    { text: "show me best candidates for python role", expected: true },
    { text: "find resumes for frontend developer", expected: true },
    { text: "top 10 candidates", expected: true },
    { text: "hello", expected: false },
    { text: "what is react", expected: false },
    { text: "give me email for john.pdf", expected: false },
    { text: "I need a senior java developer with 5+ years experience", expected: true },
    { text: "looking for react developers", expected: true },
  ];

  console.log("Testing Resume Matching Detection Logic:");
  console.log("=====================================");
  
  let passed = 0;
  let failed = 0;
  
  testCases.forEach((testCase, index) => {
    const result = isResumeMatchingRequest(testCase.text);
    const status = result === testCase.expected ? "✅ PASS" : "❌ FAIL";
    
    if (result === testCase.expected) {
      passed++;
    } else {
      failed++;
    }
    
    console.log(`${index + 1}. ${status} "${testCase.text}" → ${result} (expected: ${testCase.expected})`);
  });
  
  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  
  if (failed === 0) {
    console.log("🎉 All tests passed! The resume matching detection logic is working correctly.");
  } else {
    console.log("⚠️  Some tests failed. The detection logic may need adjustment.");
  }
}

// Run the test
testResumeMatch
