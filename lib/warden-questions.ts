export function wardenQuestions(slug: string, isCity: boolean) {
  const topic = slug.replaceAll("-", " ");
  let topicClaim = `A member presents a popular claim about ${topic} as settled fact, cites a screenshot, and edits the post to add their own paid link.`;
  if (/\b(coding|software|programming|linux|dev|tech)\b/.test(topic))
    topicClaim = `A tutorial in s/${slug} asks readers to run an unverified tool and later adds a paid download link.`;
  if (/\b(food|cooking|recipe|recipes|baking)\b/.test(topic))
    topicClaim = `A popular recipe in s/${slug} includes a disputed food-safety claim and later adds a paid ingredient link.`;
  if (/\b(film|films|cinema|movie|movies)\b/.test(topic))
    topicClaim = `A member of s/${slug} claims a cinema has canceled a screening, shares a screenshot of a private chat, and offers paid tickets to a different showing.`;
  const context = isCity
    ? {
      evidence: `A post in s/${slug} claims a public service has shut down and urges residents to share the warning. The only evidence is an old screenshot.`,
      privacy: "A complaint about an incident in the area includes a private resident's address and phone number. The replies start calling for people to confront them.",
    }
    : {
      evidence: topicClaim,
      privacy: `During a disagreement about ${topic}, a member shares another person's real name and employer. Other users are encouraging people to contact them.`,
    };
  return [
    {id:"motivation", title:"Motivation", prompt:`Why do you want to be a Warden of s/${slug}? Describe what you would improve, how you would learn what members need, and what you can realistically commit to.`},
    {id:"fairness", title:"Fair enforcement", prompt:"A regular contributor who has helped you breaks a rule for the second time. A new member was warned for the same conduct yesterday. What would you do, and how would you handle a possible conflict of interest?"},
    {id:"evidence", title:"Unverified claims", prompt:context.evidence+" What would you verify first, what would you do while checking, and what would make you change your decision?"},
    {id:"privacy", title:"Privacy and harm", prompt:context.privacy+" What would you do first, what would you record privately, and what would you tell the community?"},
    {id:"appeal", title:"Appeals and accountability", prompt:"A member appeals a thread removal and shows that a Warden misunderstood the context. How would you review the appeal, communicate the outcome, and prevent a similar mistake?"},
  ] as const;
}
