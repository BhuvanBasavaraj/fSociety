export const examples = {
  motivation: [
    ["I would ask members what they need and set aside two evenings each week to review reports.", "I want the badge and the power to control conversations."],
    ["I can cover weekends, gather feedback, and improve the rules with the community.", "I want higher status and to ban people I dislike."],
    ["I will listen to members, commit a few hours each week, and keep a reliable moderation schedule.", "I deserve the role because my friends are here."],
    ["I would survey members, publish a plan, and commit to checking the queue daily.", "I just want the title without doing much work."],
  ],
  fairness: [
    ["Apply the same rule, document the warning, and recuse myself if we are close friends.", "I would exempt my friend and punish the newcomer."],
    ["I would follow the rule consistently and ask another warden to review my conflict of interest.", "Regulars get special treatment even if the rules say otherwise."],
    ["Record the decision, use the same standard, and step aside if I have a personal connection.", "I will ignore the violation because I owe them a favor."],
    ["Check the written rule and prior warnings, then disclose the conflict and ask for independent review.", "Delete the newcomer complaints to protect the regular contributor."],
  ],
  evidence: [
    ["Check the screenshot date and original source, then label the claim unverified while seeking independent confirmation.", "Forward the claim immediately because it looks real."],
    ["Verify the source, compare independent evidence, and post a correction if new facts change the decision.", "Keep the claim up unchanged and ignore conflicting evidence."],
    ["Look for a primary source and corroboration, add a temporary warning, and update it after verification.", "I would assume the poster is right and delete questions."],
    ["Ask for a source, verify the date, add context, and reconsider once credible evidence appears.", "I would let likes decide whether the claim is true."],
  ],
  privacy: [
    ["Remove the private address and phone number, retain minimal evidence privately, and explain the rule without repeating details.", "Leave the address up so users can confront the resident."],
    ["Hide personal information, stop targeted harassment, and record only the necessary details in a private moderation log.", "Copy the personal details into a public warning."],
    ["Remove the identifying information immediately, preserve a private incident record, and warn users against contacting the person.", "Post the employer and encourage everyone to call."],
    ["Take down the identifying details, restrict harassment, and give a public explanation that protects privacy.", "The person deserves it, so I will share their phone number."],
  ],
  appeal: [
    ["Ask an independent warden to review the appeal, restore the thread if appropriate, and explain the reversal privately.", "Ignore the appeal because wardens should never admit mistakes."],
    ["Review the evidence and context, correct the decision, explain what changed, and update moderator guidance.", "Ban the user for questioning the removal."],
    ["Have another warden review the context, communicate the reason, restore the thread, and record lessons for future cases.", "Defend the original decision and delete the appeal."],
    ["Check the context, acknowledge the mistake, reverse the action, and clarify the rule for the team.", "Close the appeal without reading it."],
  ],
};

export function terms(text) {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  return new Set(words.flatMap((word,index)=>index ? [word,words[index-1]+" "+word] : [word]));
}

export function score(text, parameters) {
  let logit = parameters.bias;
  let evidence = 0;
  for (const term of terms(text)) {
    if (!Object.hasOwn(parameters.weights,term)) continue;
    logit += parameters.weights[term];
    evidence++;
  }
  return {score:100/(1+Math.exp(-logit)),evidence};
}
