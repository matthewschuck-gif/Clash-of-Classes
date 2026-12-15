/**
 * Clash of Classes -- Apps Script backend
 * File 71: the Trait Arcade card bank (69_TraitArcade.gs plays them). 30 cards per trait game:
 * 10 at each level of the EMS proficiency scale, built from the Mountaineer Mindset look-fors
 * (mountaineer-mindset 00_Config.gs TRAITS_, the 26-27 choice boards):
 *   R  Recognizing   name the look-for, or sort a clear example
 *   U  Understanding explain why: which reason, which look-for, which explanation fits
 *   A  Applying      a new situation, some of them tricky: pick the move that shows the trait
 * One line per card:  LEVEL | Look-For | Prompt | Answer | Why
 *   Answer, three kinds:
 *     a number   = the right bin in a sort game (Own It: 0 Own It, 1 Excuse, 2 Blame;
 *                  Firewall: 0 Block, 1 Flag, 2 Check, 3 Allow)
 *     a~b~c      = the right choice FIRST, then the wrong ones (the game shuffles them)
 *     blank      = "which look-for is this?": the choices are this trait's look-fors
 *   A card whose Why starts with "!" is a tricky one (the ! is not shown).
 * Edit cards on the Trait Cards tab (menu: Copy the Trait Arcade cards to the sheet): untick Show to
 * hide one, change any wording, or add rows with a new Id. The tab wins over this file.
 */

const TRAIT_CARDS_RAW_ = {
  ownit: `
R|Responsibility|"I broke the vase. I'll use my allowance to replace it."|0|Owning it names what you did and fixes it.
R|Responsibility|"I didn't finish the lab because the instructions were confusing."|1|An excuse explains it away instead of owning it.
R|Responsibility|"We lost because Jordan kept dropping the ball."|2|Blame points at someone else.
R|Consistency|"I said I'd bring the poster board, so I picked it up last night."|0|Following through on your word is owning it.
R|Responsibility|"It's not my fault I was late. The bus is always slow."|2|Pointing at the bus is blame.
R|Responsibility|"I was going to study, but there was a lot going on this week."|1|"A lot going on" explains it away.
R|Principles|"I got extra change by mistake, so I gave it back to the cashier."|0|Doing right when it isn't your fault is owning it.
R|Responsibility|"Everyone else was talking too, so why am I the one in trouble?"|2|Pointing at everyone else is blame.
R|Responsibility|"I forgot my homework, but I'll turn it in tomorrow before first bell."|0|Admitting it and making a plan is owning it.
R|Responsibility|"My phone died, so I couldn't text you back about the project."|1|Even if it's true, it's an excuse when there's no plan to fix it.
U|Consistency|You promised your team you'd finish the slides. You stay up to finish them.||Consistency means your actions match your words.
U|Principles|You find a phone on the bus and turn it in to the office, even though nobody saw you pick it up.||Principles means doing right even when no one is looking.
U|Responsibility|You tell the teacher, "That mistake was mine. Can I redo it?"||Responsibility means owning your actions and the results.
U|Principles|A friend sends you the answers to tonight's quiz. You delete it without looking.||Principles: you act ethically even if no one would know.
U|Consistency|You say you'll stop interrupting, and for the whole week you wait your turn.||Consistency: your words and actions line up over time.
U|Responsibility|Your group's score drops because you missed a deadline. You tell the group and offer to fix it.||Responsibility: owning the results of your actions.
U|Consistency|You told your coach you'd be at practice. You go even though your friends are hanging out.||Consistency is following through.
U|Principles|The sub doesn't take attendance. You still stay in class the whole period.||Principles: right even when unwatched.
U|Responsibility|You knock over someone's tray by accident and help them clean it up and get a new one.||Responsibility includes fixing the results, even accidents.
U|Consistency|You tell your little brother you'll help with his reading every night, and you actually do.||Consistency: keeping your word, night after night.
A|Responsibility|You told a friend's secret by accident. What's the integrity move?|Tell them it was you, apologize, and ask how to make it right~Hope they never find out who told~Say someone else probably told too|Owning it, even when it's awkward, builds trust back.
A|Principles|The answer key is left open on the teacher's desk while they step out. What do you do?|Don't look, and let the teacher know it's out~Take a quick peek since it's their mistake~Tell your friends so it's fair for everyone|!It's their mistake, but your choice. Principles hold when no one is looking.
A|Responsibility|Your group project gets a C. You know you did the least work. What do you say?|"I didn't pull my weight. Next time I'll take a bigger part."~"The topic was boring, so it's hard to care."~"Our group just didn't work well together."|!"Our group" sounds fair but hides your part. Owning it names it.
A|Consistency|You promised to help a friend study Friday, then get invited to a party. What's the integrity move?|Keep your promise, or talk to your friend first and find a new time together~Go to the party and text that something came up~Go to the party since your friend will understand|!Changing plans can be OK, but only honestly and together.
A|Principles|Your friend asks you to say they were with you so they won't get in trouble. What do you do?|Say no kindly, and don't lie for them~Say yes, since friends cover for friends~Say you don't remember|!Loyalty never means lying. "I don't remember" is still a lie.
A|Responsibility|You scratched a car in the parking lot with your bike. No one saw. What's the move?|Find the owner or leave a note with a way to reach you~Ride away fast~Wait to see if anyone noticed first|Owning results means acting even when no one saw.
A|Consistency|You said you'd quit making fun of a classmate, but your friends start up again. What do you do?|Stick to what you said and don't join in~Join in a little so you fit in~Laugh but don't say anything|!Laughing along is still joining in. Consistency means your actions match your words.
A|Responsibility|You get a detention you didn't totally deserve. You did talk, but less than others. What's the integrity move?|Own your part, serve it, and talk to the teacher calmly later~Argue that others were worse~Skip it since it isn't fair|!You can disagree and still own your part.
A|Principles|An online quiz lets you open a new tab during the test. The teacher said no other tabs. What do you do?|Keep to the rule, even though nobody would know~Look up just one answer~Use it since the site allows it|!"The site allows it" isn't the rule your teacher set.
A|Responsibility|You borrowed a book and spilled juice on it. The owner hasn't asked for it back. What's the move?|Tell them now and offer to replace it~Return it later and hope they don't look~Keep it until they forget|Owning it early is easier on everyone, and on you.
`,
  notyet: `
R|Persistence|You keep working on a hard math problem for 20 minutes instead of quitting.||Persistence: sustained effort on hard things over time.
R|Feedback|You ask your teacher, "What should I fix to make this better?"||Feedback: seeking it out and using it to improve.
R|Mindset|You sign up for the advanced class because it looks challenging.||Mindset: open to and embracing challenges.
R|Awareness|You know you got better at free throws because you practiced every day.||Awareness: learning comes from effort and practice.
R|Persistence|You failed your first try at the skateboard trick, so you keep practicing all week.||Persistence: you keep going over time.
R|Mindset|Instead of "I can't do this," you say "I can't do this YET."||Mindset: seeing challenges as a chance to grow.
R|Feedback|You read every comment your teacher left on your essay and revise it.||Feedback: using it to improve.
R|Awareness|You realize your reading got faster because you read 20 minutes every night.||Awareness: effort and practice build ability.
R|Mindset|You pick the hardest level of the puzzle on purpose.||Mindset: embracing challenge.
R|Feedback|After the game, you ask your coach what you should work on.||Feedback: asking for it to grow.
U|Awareness|Why does practicing spelling words for 10 minutes a day help more than cramming the night before?|Your brain builds and keeps skills through steady practice over time~Cramming is against the rules~Spelling is easier at night|Awareness: learning is built and kept through continual practice.
U|Mindset|What does it mean to say "I can't do this YET"?|Your ability can grow with effort, so you're not there yet~You'll never be able to do it~Someone else should do it for you|The word "yet" shows growth: abilities develop over time.
U|Feedback|Why is it smart to ask for feedback BEFORE the final draft is due?|You can use it to improve while there's still time~So the teacher grades it easier~So you don't have to finish it|Feedback helps most when you can still use it.
U|Persistence|Your friend says, "If I'm not good at it right away, I must not be smart." What's wrong with that?|Most skills take time and effort, so struggling is part of learning~Nothing, being smart means it's easy~They should only do easy things|Persistence: struggle is part of learning.
U|Mindset|Why might a mistake be useful?|It shows you what to learn next~It means you should quit~It proves the work was too hard|Mistakes are information for growth.
U|Feedback|Your teacher writes "Explain your thinking more." What's the growth-mindset way to read that?|It's a clue for exactly how to improve next time~The teacher doesn't like you~You're bad at writing|Feedback is a map to getting better.
U|Awareness|You were bad at typing in September and good in December. What changed?|You practiced, and practice built the skill~You got a new keyboard~You were always good, just unlucky|Awareness: ability grows through effort.
U|Persistence|Why do athletes repeat the same drill over and over?|Steady effort over time makes skills stronger and more automatic~Coaches run out of ideas~It's punishment|Persistence: sustained effort over time.
U|Mindset|Why would someone choose a harder book even if it takes longer?|Challenges stretch your brain and help you grow~Harder books always have better pictures~To impress people|Mindset: embracing challenges.
U|Feedback|What's the difference between feedback and criticism meant to hurt?|Feedback is specific and helps you improve~They're the same thing~Feedback is always nice|Good feedback is a tool, even when it stings.
A|Persistence|You got a 58 on the science test. What's the growth-mindset move?|Look at what you missed, ask about it, and make a study plan~Decide you're just not a science person~Stop studying since it didn't help|Persistence plus feedback turns a low score into a starting point.
A|Feedback|Your art teacher says your drawing's proportions are off. You worked hard on it. What do you do?|Ask how to fix the proportions and try again~Say they just don't get your style~Throw the drawing away|!Hard work plus feedback beats hard work alone.
A|Mindset|You can join the easy group or the challenge group for the project. What shows a growth mindset?|Try the challenge group and ask for help when you need it~Pick easy so you get an A for sure~Pick whatever your friends pick|!Grades matter, but choosing growth when you can is the growth mindset.
A|Awareness|You beat your old mile time. Your friend says, "You're just naturally fast." What's the best response?|"Thanks! I've been running three times a week."~"Yeah, I was born fast."~"I guess I got lucky."|!Taking credit for practice shows awareness of how you grew.
A|Persistence|You've tried the coding challenge 4 times and it still has a bug. What now?|Take a short break, then test one small part at a time~Give up, coding isn't for you~Copy someone else's code|Persistence can mean changing strategy, not just trying harder.
A|Feedback|A classmate gives you rough but correct feedback on your speech. What's the move?|Thank them and use the useful parts~Give them rough feedback back~Ignore it because of how they said it|!Feedback can be useful even when it's delivered badly.
A|Mindset|You're the best in class at math. A new unit makes you feel stuck for the first time. What do you think?|"This is how learning feels. I'll work at it."~"Maybe I was never good at math."~"This unit doesn't matter."|!Even strong students need a growth mindset. Being stuck is part of learning.
A|Persistence|Your goal is to make the basketball team. You got cut this year. What's the best plan?|Ask the coach what to work on and practice it all year~Never try out again~Switch sports right away so it doesn't happen again|Persistence plus feedback turns "cut" into "not yet."
A|Awareness|You want to learn guitar. Which plan shows you understand how learning works?|Practice 15 minutes every day~Practice 3 hours once a month~Watch videos but never play|Small, steady practice builds skills that last.
A|Feedback|You get your graded essay back. What do you do first?|Read the comments and pick one thing to improve~Look at the grade and put it away~Compare grades with friends|The comments are where the growth is.
`,
  switchback: `
R|Gathering Information|Before choosing a phone plan, you look up prices, coverage, and reviews.||Gathering Information: collect what you need first.
R|Analyzing Information|You check whether a website is reliable before using it for your report.||Analyzing Information: is it accurate and relevant?
R|Identifying Solutions|Your team lists five possible ways to raise money for the trip.||Identifying Solutions: consider many possibilities.
R|Taking Action|After deciding, you book the room and send the invite.||Taking Action: make the decision and do it.
R|Reflecting|After the bake sale, your group talks about what worked and what to change.||Reflecting: look at the outcome and adjust.
R|Gathering Information|You survey 30 students to find out why the library is empty at lunch.||Gathering Information: data and perspectives.
R|Analyzing Information|You notice two sources disagree, so you check which one has evidence.||Analyzing: weighing accuracy.
R|Identifying Solutions|Before picking a science-fair topic, you brainstorm ten ideas.||Identifying Solutions: many options first.
R|Reflecting|Your experiment failed, so you write down what you'd change next time.||Reflecting: learn from the outcome, success or failure.
R|Taking Action|You choose the best plan and gather the supplies to start building.||Taking Action: use resources to act on a solution.
U|Gathering Information|Why should you gather information before solving a problem?|So your solution fits the real problem, not a guess~So it takes longer~So you can blame the data later|Good decisions start with good information.
U|Analyzing Information|A post says "9 out of 10 kids hate homework" but has no source. Why be careful?|You can't tell if it's accurate or who was asked~Numbers are always true~It's too short|Analyzing means checking accuracy and relevance.
U|Identifying Solutions|Why list several solutions instead of going with your first idea?|Comparing options helps you pick the best one~The first idea is always wrong~It makes the problem bigger|Considering options leads to sounder judgments.
U|Reflecting|Why reflect even when something worked?|You learn what made it work so you can do it again~You don't need to if it worked~To find someone to blame|Reflecting on success matters too.
U|Taking Action|Your group has a great plan but never starts. What's missing?|Taking action: deciding and using resources to begin~More brainstorming~A longer meeting|Plans only matter when you act on them.
U|Analyzing Information|Why compare the information you gathered?|To find what's accurate and what actually matters to the problem~To make the list longer~To pick the most exciting fact|Analysis turns information into conclusions.
U|Gathering Information|Why ask people with different views about a school problem?|Different perspectives show parts of the problem you might miss~To start an argument~So the answer is a tie|Perspectives deepen understanding.
U|Reflecting|Your fundraiser made less than you hoped. What's the point of reflecting now?|To figure out adjustments that would improve it next time~To feel bad about it~To prove it was someone's fault|Reflecting: interpret the outcome and adjust.
U|Identifying Solutions|What makes a judgment "sound"?|It's based on evidence and comparing possible choices~It's the one that's fastest~It's what the loudest person wants|Sound judgment weighs possibilities.
U|Taking Action|Why use "available resources" when taking action?|Using what you already have makes the plan realistic~Resources aren't important~So you can spend more money|Action works best with the resources at hand.
A|Gathering Information|The cafeteria line is too long. What should your team do FIRST?|Time the line for a few days and see when it backs up~Add a second line right away~Ask one friend what they think|!Asking one friend is gathering a little. Real data comes first.
A|Analyzing Information|Two websites give different dates for the same event. What do you do?|Check a third, trusted source and look for evidence~Use whichever came up first~Average the two dates|Analyzing means testing accuracy.
A|Identifying Solutions|Your team's poster idea won't fit the space. What's the best next step?|List a few new layouts and compare them~Keep the same plan and squeeze it~Quit the poster|Several possibilities lead to a sound choice.
A|Taking Action|You've compared three fundraiser ideas and the car wash wins. What now?|Pick a date, ask for supplies, and assign jobs~Keep comparing more ideas~Wait for someone else to start|!More ideas can feel productive, but now it's time to act.
A|Reflecting|Your science project worked, but took twice as long as planned. What's a good reflection?|What slowed us down, and how can we plan time better?~It worked, so nothing to think about~We should never do projects again|Reflecting on success improves the next one.
A|Analyzing Information|A classmate says, "Everyone thinks the dress code is unfair." What do you ask?|"How do you know? Who did you ask?"~"You're right, everyone does."~"I don't care."|!Checking claims is analysis, even when you agree.
A|Gathering Information|You want to start a club, but you're not sure anyone will join. First move?|Ask students if they'd be interested, and when they're free~Make T-shirts~Pick a meeting day and hope|Gather information before investing.
A|Identifying Solutions|Your locker keeps jamming. Which is the best problem-solving move?|Think of a few fixes, like asking the custodian or switching lockers, and pick one~Kick it every day~Stop using a locker|Consider possibilities, then decide.
A|Taking Action|You decided to study 20 minutes a day for the test. It's day 1. What do you do?|Set a timer and start today~Make a fancier plan first~Wait until the weekend|!Planning more can be stalling. Act on the plan.
A|Reflecting|Your class's recycling idea failed: bins were full of trash. Best reflection?|Look at why it happened and try clearer signs or new bin spots~Say recycling doesn't work~Blame the students who used it wrong|Reflecting means adjusting, not quitting or blaming.
`,
  remix: `
R|Original Ideas|You invent a brand-new game for gym class that mixes tag and trivia.||Original Ideas: imagining something new.
R|Techniques|You sketch, make a mind map, and ask a friend for feedback on your idea.||Techniques: different ways to imagine and get feedback.
R|Iteration|After testing your paper airplane, you change the wings and test again.||Iteration: use feedback, improve, repeat.
R|Implementation|You realize your design needs to cost under $20, so you change the materials.||Implementation: working within real limits.
R|Original Ideas|Instead of a normal book report, you make a podcast episode as the main character.||Original Ideas: a unique perspective.
R|Techniques|You use sticky notes to brainstorm 20 ideas in 5 minutes.||Techniques: brainstorming strategies.
R|Iteration|Your story's ending confused readers, so you rewrite it.||Iteration: design is an ongoing process.
R|Implementation|Your mural plan is too big for the wall, so you scale it down.||Implementation: adapting to the situation.
R|Iteration|Version 1 of your app was slow, so you made version 2 faster.||Iteration: improving through versions.
R|Techniques|You build a quick cardboard model before making the real thing.||Techniques: visualizing with a prototype.
U|Iteration|Why is a first draft rarely the final draft?|Feedback and testing show ways to improve it~First drafts are always bad~Teachers make you rewrite for no reason|Effective design is ongoing and adaptive.
U|Original Ideas|What makes an idea "original"?|It brings a new angle or combines things in a new way~It's the first one you thought of~It's the most expensive|Original ideas imagine new possibilities.
U|Implementation|Why think about limits like time, money, and space?|So your idea can actually become real~Limits stop all creativity~So you can skip the hard parts|Moving from idea to action means knowing the limits.
U|Techniques|Why use more than one brainstorming technique?|Different techniques uncover different ideas~One is always enough~It makes the meeting longer|Variety of techniques, variety of ideas.
U|Iteration|Your robot fell over in testing. Why is that useful?|It shows what to change in the next version~It means robots are a bad idea~It proves the test was unfair|Failure in testing is feedback for iteration.
U|Original Ideas|Why might "What if...?" questions help creativity?|They push you to imagine new possibilities~They waste time~They only work in science|Imagining new opportunities starts with "what if."
U|Techniques|Why get feedback BEFORE you build the final version?|It's cheaper and faster to change an idea early~Feedback only matters at the end~So others do the work|Early feedback saves time.
U|Implementation|A great idea needs 3 weeks, but you have 1. What does implementation thinking say?|Adapt the idea to fit the time you have~Give up the idea~Ignore the deadline|Understand situational limits.
U|Original Ideas|Why can mixing two ideas create something new?|Combining ideas can create possibilities neither had alone~Two ideas are just confusing~It's copying|Remixing is a path to originality.
U|Iteration|What does "ongoing and adaptive" mean in design?|You keep testing and changing based on what you learn~You never finish anything~You copy what's popular|Design keeps improving.
A|Original Ideas|Your class must design a way to keep hallways litter-free. Which idea adds the most original twist?|A trash-can basketball hoop with a squad scoreboard~A bigger trash can~A rule that says no littering|A new angle makes people want to join in.
A|Iteration|Your poster got feedback: "Hard to read from far away." What's the best next step?|Make the text bigger, then check it again from across the room~Keep it, since you like it~Start a totally different poster|Iterate on the feedback, then test again.
A|Implementation|Your dream lunch-club idea needs a room every day, but rooms are only free Tuesdays. What now?|Start it on Tuesdays and grow from there~Cancel the club~Meet in the hallway without asking|Fit the idea to real limits.
A|Techniques|Your group is stuck with zero ideas. Which technique helps most?|Everyone sketches 3 wild ideas silently for 3 minutes, then shares~Wait for inspiration~Let the loudest person decide|Structured brainstorming gets ideas flowing.
A|Original Ideas|Everyone is making a slideshow for the project. How can you stand out and still meet the goal?|Make a short video interview as an expert on the topic~Make the same slideshow with more slides~Skip the project|!Original doesn't mean ignoring the goal. It's a fresh way to meet it.
A|Iteration|Your game prototype is fun but too easy. Best move?|Add one challenge, playtest it, and adjust~Make it 10 times harder all at once~Stop working on it|!Small changes plus testing beat one giant change.
A|Implementation|Your science-fair volcano needs supplies that cost $40. Your budget is $10. What do you do?|Find cheaper materials that still show the reaction~Ask to skip the fair~Buy them and hope someone pays you back|Creativity works within limits.
A|Techniques|You want feedback on your story but you're nervous. Which technique works best?|Ask a friend two specific questions about it~Never show anyone~Post it and read every comment|Specific feedback questions feel safer and help more.
A|Original Ideas|For a "design a better backpack" challenge, which idea is most original?|A strap that turns into a seat for long bus-stop waits~A blue backpack~A backpack with one more pocket|!One more pocket is an improvement, but the seat is a new possibility.
A|Iteration|Test users say your app's buttons are confusing. What do you do?|Redesign the buttons and test with users again~Tell users to try harder~Add more buttons|Feedback, change, test again.
`,
  ropeteam: `
R|Collaboration|Your group plans the project together and decides who does what.||Collaboration: planning and deciding together.
R|Dynamics|Jo is great at drawing, so the team asks Jo to design the poster.||Dynamics: using each person's skills.
R|Compromise|You wanted red, she wanted blue. You agree on a red-and-blue design.||Compromise: valuing others' ideas.
R|Accountability|You told your team you'd finish the research by Friday, and you did.||Accountability: owning your part of the team's work.
R|Dynamics|The quiet student is great at details, so they become the fact-checker.||Dynamics: the right job for each person.
R|Collaboration|Your team sets one common goal before starting.||Collaboration: a common goal.
R|Compromise|You use a teammate's idea for the intro, even though yours was different.||Compromise: incorporating others' ideas.
R|Accountability|Your team checks in each day so everyone knows who's on track.||Accountability: mutual expectations.
R|Collaboration|Instead of dividing and disappearing, your team meets to connect the pieces.||Collaboration: interdependent work.
R|Accountability|You trust your teammate to finish their slide and don't redo it.||Accountability: trust in team members.
U|Collaboration|Why is a group project different from four people doing solo projects?|Teammates depend on each other to reach one goal~It isn't different~Only one person does the work|Collaboration is interdependent.
U|Dynamics|Why give jobs based on strengths?|The team moves faster and better when people do what they're good at~So nobody has to learn anything~To keep people happy|Dynamics: use each person's skills to help the team.
U|Compromise|Why is compromise not the same as losing?|The final idea gets better by using everyone's strengths~It is losing~It means nobody gets anything|Compromise values others' ideas and expertise.
U|Accountability|Why does a team need agreed-upon responsibilities?|So everyone knows what to count on each other for~So someone can be blamed~So the leader does less|Mutual accountability needs clear agreements.
U|Dynamics|Your team has two leaders and no one doing research. What's the problem?|The team isn't using each person's skills where they're needed~Two leaders is always best~Research doesn't matter|Dynamics: the right mix of roles.
U|Compromise|Why listen to a teammate's idea you don't like at first?|Their perspective may solve something your idea doesn't~To be polite only~So they'll listen next time|Compromise means valuing perspectives.
U|Collaboration|Why make decisions as a group instead of one person deciding?|Shared decisions get buy-in and better ideas~It's faster~It's a rule|Collaboration is shared decision-making.
U|Accountability|What does "mutual accountability" mean?|Everyone is responsible to each other, not just to the teacher~Only the leader is responsible~Nobody is responsible|We hold each other up.
U|Dynamics|Why might a team ask the shy member what they think?|Every person's skills and ideas help the team progress~To embarrass them~Shy people are always right|Dynamics includes everyone.
U|Compromise|What's a sign your team compromised well?|The final work includes ideas from several teammates~One person's idea won~Everyone is upset|Good compromise blends ideas.
A|Dynamics|Maya and Jo both want to lead the poster. Sam hasn't said anything. Best team move?|Maya plans, Jo builds, and ask Sam what part they want~Flip a coin for leader~You do it yourself so it's done right|!A coin flip is fair, but it doesn't use anyone's skills.
A|Accountability|A teammate hasn't done their part and it's due tomorrow. What do you do?|Check in kindly, ask what's in the way, and help plan the rest~Do their part and say nothing~Tell the teacher without talking to them first|!Doing it for them feels helpful, but mutual accountability means talking first.
A|Compromise|Your team is split 2-2 on the project topic. What's the best move?|Look for a topic that combines the best of both~Vote again until someone gives up~Let the teacher pick|Compromise blends ideas.
A|Collaboration|Your team divided the work, but the parts don't connect. What now?|Meet to plan how the pieces fit into one goal~Turn it in as is~Redo everything yourself|Collaboration is interdependent planning.
A|Dynamics|You're great at speaking, but your team assigned you the spreadsheet. What's the best move?|Offer to present, and ask who'd rather do the spreadsheet~Do a bad job so they switch~Complain to the teacher|Speak up about strengths respectfully.
A|Accountability|You promised to bring the supplies but forgot. The team is waiting. What's the move?|Own it, tell them now, and fix it fast, like borrowing from the class~Say your parent forgot~Hope no one notices|Accountability means owning your part.
A|Compromise|A teammate's idea is better than yours. What shows teamwork?|Say so and build on their idea~Keep pushing yours anyway~Stay quiet and stop helping|!It can sting, but backing the best idea helps the team.
A|Collaboration|One teammate does everything and won't let others help. What do you suggest?|Plan together who does what so everyone has a real part~Let them, since it gets done~Quit the group|Collaboration is shared.
A|Dynamics|A new student joins your team mid-project. What's the best move?|Ask what they're good at and give them a real role~Give them nothing so they don't mess up~Give them the hardest part|Dynamics: use every member's skills.
A|Accountability|Your team agreed on a deadline, and you'll miss it by a day. What do you do?|Tell the team early and share how you'll catch up~Say nothing and turn it in late~Blame the homework load|Early honesty keeps trust.
`,
  signal: `
R|Active Listening|You nod, make eye contact, and repeat back what your friend said.||Active Listening: showing you're processing.
R|Meaningful Inquiry|You ask, "What do you mean by that?" to understand better.||Meaningful Inquiry: clarifying questions.
R|Audience|You explain the game more simply to your little cousin than to your friends.||Audience: adjusting for who's listening.
R|Clear Purpose|You start your speech with, "Today I'll convince you we need longer lunch."||Clear Purpose: knowing why you're communicating.
R|Active Listening|You put your phone down when your friend talks about their bad day.||Active Listening: full attention.
R|Meaningful Inquiry|You ask the teacher, "Can you give an example?"||Meaningful Inquiry: asking to understand more.
R|Audience|You use formal language in an email to the principal.||Audience: matching the reader.
R|Clear Purpose|Your poster has one big message instead of ten small ones.||Clear Purpose: one goal, clearly.
R|Active Listening|You say, "That sounds really frustrating," when a classmate is upset.||Active Listening: acknowledging feelings.
R|Meaningful Inquiry|Before answering, you ask, "Do you want advice or just someone to listen?"||Meaningful Inquiry: clarify before responding.
U|Active Listening|Why repeat back what someone said?|It shows you understood and lets them correct you~It wastes time~It's just polite|Active listening makes meaning together.
U|Audience|Why would you explain something differently to a 2nd grader?|They have different background knowledge than you do~Little kids aren't smart~You should never explain things|Audience shapes strategy.
U|Clear Purpose|Why decide your purpose before you write a message?|Knowing if you're informing or persuading shapes what you say~Purpose doesn't matter~Longer is always better|Clear purpose drives language and format.
U|Meaningful Inquiry|Why ask a clarifying question instead of guessing?|You get the real meaning and avoid misunderstandings~It makes you look smart~Guessing is faster|Inquiry builds understanding.
U|Active Listening|Your friend is upset. Why acknowledge their feelings before giving advice?|They feel heard and are more ready to listen~Feelings don't matter~Advice always comes first|Acknowledging feelings is part of listening.
U|Audience|Why text a friend differently than you email a teacher?|Different audiences expect different language~There's no difference~Teachers don't read emails|Awareness of audience.
U|Clear Purpose|A flyer has tiny text, five topics, and no date. What's wrong?|The purpose and key info aren't clear~Not enough colors~It needs more topics|Clear purpose plus the right format.
U|Meaningful Inquiry|What makes a question "meaningful"?|It helps you understand the problem or person better~It's very long~It's about you|Inquiry aims at understanding.
U|Active Listening|Why is interrupting a listening problem?|You stop processing their message to plan your own~It's only rude~It isn't a problem|Listening means engaging with their message.
U|Clear Purpose|Why choose a video instead of an essay for some messages?|The format should fit the purpose and audience~Videos are always better~Essays are banned|Format matters for purpose.
A|Active Listening|Riley texts: "idk, everyone already has a group for the project 🙁" Best reply?|"That sounds rough. Want to join ours? We need a designer."~"Just pick any group lol"~"Why didn't you ask sooner?"|Acknowledge the feeling, then help.
A|Meaningful Inquiry|Your teacher says, "Make your project more meaningful." You're confused. What do you say?|"Can you show me an example of what meaningful looks like?"~"OK," then guess~Nothing, and turn it in as is|A clarifying question beats guessing.
A|Audience|You're presenting a science fair project to 2nd graders. Best opening?|"Have you ever wondered why ice floats? Let's find out!"~"My hypothesis concerns density coefficients."~Read your report word for word|Match your audience's background.
A|Clear Purpose|You want the school to add a recycling bin. Which message works best?|"We throw away 200 bottles a day. One bin by the cafeteria could fix that."~"Recycling is cool."~A long list of every environmental fact you know|!More facts aren't always better. One clear point persuades.
A|Active Listening|A friend says their parents are getting divorced. What's the best first response?|"That's a lot. I'm here if you want to talk."~"My parents fight too."~"At least you get two birthdays!"|!Relating to your own story can shift the focus away from them.
A|Meaningful Inquiry|In a group argument, two people say opposite things about the plan. What do you ask?|"What part of the plan worries each of you?"~"Who's right?"~"Can we just vote?"|Inquiry finds what's really going on.
A|Audience|You need to ask the principal for a club room. Best message?|"Good morning, Mr. Lee. Could we use Room 12 on Tuesdays for a coding club?"~"yo can we get a room"~A message with lots of emojis|Formal audience, formal message.
A|Clear Purpose|Your squad's hype video is 6 minutes long, and people stop watching. Fix?|Cut it to the best 45 seconds with one clear message~Add more music~Make it 10 minutes|Purpose and format work together.
A|Active Listening|A teammate says, "Fine, whatever," but looks upset. What's the move?|"You seem bothered. Did I miss something you wanted to say?"~Take "fine" as a yes and move on~Tell them to cheer up|!Listening includes what people don't say out loud.
A|Meaningful Inquiry|A new student says your school is "weird." Best response?|"What's different from your old school?"~"No, YOU'RE weird."~Ignore it|Ask to understand their perspective.
`,
  fuel: `
R|Self-Awareness|You notice you learn best when you can draw your notes.||Self-Awareness: knowing your preferences and strengths.
R|Emotional Regulation|When you get angry, you take three deep breaths before answering.||Emotional Regulation: a strategy for the moment.
R|Physical Health & Safety|You choose water and fruit instead of soda before the game.||Physical Health: healthy choices.
R|Goal Setting & Management|You set a goal to read 4 books this month and track it on a chart.||Goal Setting: plan, act, monitor.
R|Self-Awareness|You know you get distracted with music on, so you study in quiet.||Self-Awareness: knowing what helps you.
R|Emotional Regulation|You feel nervous before the test, so you use positive self-talk.||Emotional Regulation: choosing a strategy.
R|Physical Health & Safety|You wear a helmet when you ride your bike.||Safety: a safe choice.
R|Goal Setting & Management|Halfway through the month, you check your progress and adjust your plan.||Goal Management: monitor and adjust.
R|Physical Health & Safety|You put your phone away an hour before bed to sleep better.||Health: sleep affects learning.
R|Self-Awareness|You realize you're great at helping others, and want to get better at speaking up.||Self-Awareness: strengths and growth areas.
U|Emotional Regulation|Why match the size of your response to the size of the problem?|A small problem doesn't need a huge reaction~Big reactions get problems solved faster~Feelings should be hidden|Size of emotion vs. size of response.
U|Physical Health & Safety|Why does sleep matter for school?|Sleep helps your brain focus and remember~It doesn't matter~Only athletes need sleep|Sleep is part of physical health and learning.
U|Goal Setting & Management|Why check your progress on a goal before the deadline?|So you can adjust your plan while there's time~To feel bad~Checking is cheating|Monitor progress and make adjustments.
U|Self-Awareness|Why is knowing your strengths useful?|You can use them on purpose and pick good challenges~So you can brag~It isn't useful|Reflection guides choices.
U|Emotional Regulation|Why name your emotion ("I'm frustrated") before acting?|Naming it helps you choose a better response~It makes the emotion worse~You never should|Labeling emotions supports regulation.
U|Physical Health & Safety|Why does breakfast affect your morning?|Food fuels your energy and focus~It only matters for adults~It makes you sleepy|Nutrition affects learning.
U|Goal Setting & Management|Why share your goal with someone?|They can support you and help you stay on track~So they do it for you~So you can't change it|Sharing progress builds support.
U|Self-Awareness|Why reflect on what stresses you?|You can plan for it and pick strategies ahead of time~So you can avoid everything~It's not useful|Self-awareness supports growth.
U|Emotional Regulation|Why might a short walk help when you're upset?|It gives your body and brain time to calm before you respond~It's running away~It makes you angrier|A strategy to respond appropriately.
U|Physical Health & Safety|What makes a choice "unsafe"?|It risks harm to you or others~It's new~It's boring|Evaluate safe and unsafe choices.
A|Emotional Regulation|It's 11:30 PM, you have a test tomorrow, and your group chat is blowing up. Best move?|Mute the chat, do a quick review, and go to sleep~Drink an energy drink and study till 2~Stay in the chat so you don't miss out|!Studying more feels responsible, but sleep helps memory more.
A|Physical Health & Safety|A friend dares you to jump off the shed roof for a video. What do you do?|Say no and suggest a safer challenge~Do it once so they stop asking~Film them doing it instead|Safe choices for you and others.
A|Goal Setting & Management|Your goal was 30 minutes of exercise a day, but you've missed 3 days. What now?|Adjust the plan, like 15 minutes daily, and keep going~Quit the goal~Do 2 hours tomorrow to catch up|!Making up all at once can backfire. Adjust and keep going.
A|Self-Awareness|You have a choice of after-school clubs. How should you decide?|Think about what you enjoy and what you want to get better at~Join whatever your friends join~Join the most popular one|Choices based on reflection.
A|Emotional Regulation|You lose a close game and want to throw your controller. What's the best strategy?|Set it down, step away for a minute, then decide what's next~Throw it, since it's yours~Blame your teammate in chat|Pick a strategy that fits the moment.
A|Physical Health & Safety|Someone online you don't know asks to meet up. What do you do?|Don't go, and tell a trusted adult~Go but bring a friend~Ask them for a photo first|!Bringing a friend still isn't safe. Tell a trusted adult.
A|Goal Setting & Management|You want to raise your math grade from a C to a B. Which plan is best?|Do 10 practice problems nightly and check in with the teacher weekly~Hope it goes up~Study all night before the final|Action plan plus monitoring.
A|Self-Awareness|You keep feeling drained after hours of scrolling. What's a self-aware move?|Notice the pattern and set a time limit~Scroll more to relax~Ignore it|Reflect, then choose.
A|Emotional Regulation|A classmate says something rude about your outfit. Best response?|Stay calm, say "Not cool," and walk away~Yell back louder~Cry and leave class|Respond appropriately in the moment.
A|Physical Health & Safety|You feel sick but have a big game tonight. What's the healthy choice?|Tell your coach and parent, and rest if you need to~Play anyway and tell no one~Take random pills from a friend|Evaluate the impact on your health.
`,
  storm: `
R|Perseverance|You lose the first round but bounce back and win the next.||Perseverance: rebound from setbacks.
R|Dedication|You practice your instrument every day for the concert, even when it's hard.||Dedication: consistent work toward a goal.
R|Reflection|After a bad game, you watch the video to see what to improve.||Reflection: use challenges to improve.
R|Perseverance|Your project gets deleted, so you take a breath and start rebuilding.||Perseverance: responding positively to the unexpected.
R|Dedication|You keep studying for the spelling bee every night for a month.||Dedication: courage and determination over time.
R|Reflection|You write down what went wrong on the test so you can avoid it next time.||Reflection: learning from challenges.
R|Perseverance|You got cut from the play, so you join the stage crew to stay involved.||Perseverance: rebound and adapt.
R|Dedication|You keep running even when you're tired at the end of the mile.||Dedication: determination.
R|Reflection|You ask your coach what to work on after the loss.||Reflection: feedback as an opportunity.
R|Perseverance|You fall during the skating show, get up, and finish strong.||Perseverance: get back up.
U|Perseverance|Why is bouncing back from a setback important?|Setbacks happen to everyone, and rebounding is how you reach goals~It isn't, just avoid setbacks~So no one sees you fail|Perseverance means rebounding.
U|Dedication|What's the difference between dedication and a single big effort?|Dedication is steady work over a long time~They're the same~Dedication is only for adults|Consistently working toward goals.
U|Reflection|Why think about a challenge after it's over?|It turns the experience into lessons for next time~To feel bad again~It's not useful|Reflection uses challenges for improvement.
U|Perseverance|Why does "responding positively" matter after a surprise problem?|A calm, positive response helps you find a way forward~Positive people never have problems~It hides the problem|Positive response leads to solutions.
U|Dedication|Why does courage matter for reaching a goal?|Goals often need you to try scary or hard things~Courage only matters in movies~It doesn't|Courage plus determination.
U|Reflection|Why is feedback after a failure valuable?|It shows exactly what to improve~It means you failed~It's only criticism|Feedback is an opportunity.
U|Perseverance|What does "grit" mean?|Sticking with something hard even when it's not fun~Never feeling tired~Being the best right away|Grit: persist through adversity.
U|Dedication|Why set small daily goals for a big goal?|Small steps add up and keep you consistent~Big goals are impossible~Daily goals are boring|Consistency builds results.
U|Reflection|Why might a setback make you stronger next time?|You learn what to change and how to handle it~Setbacks never help~It proves you'll fail again|Reflection makes setbacks useful.
U|Perseverance|Why might someone quit after one failure?|They see failure as final instead of a step~They're lazy~Quitting is always smart|Perseverance sees failure as a step.
A|Perseverance|You got cut from the team. Which choice shows perseverance?|Ask the coach what to work on and try out again next season~Quit sports forever~Say the coach is unfair and move on|!Moving on can be fine, but blaming the coach skips the lesson.
A|Dedication|You're learning to play guitar, and your fingers hurt. What's the dedicated move?|Keep practicing in shorter sessions while your fingers toughen up~Quit, since it hurts~Only practice when it's fun|Determination plus smart pacing.
A|Reflection|You lost the debate. What's the best reflection question?|"Which argument didn't land, and why?"~"Why are the judges unfair?"~"Why do I even try?"|Reflection is specific and forward-looking.
A|Perseverance|Your science experiment fails the day before the fair. What now?|Explain what happened and what you learned, which still counts as science~Don't show up~Fake the results|!A failed experiment can still be good science. Faking results is never OK.
A|Dedication|Your goal is to make honor roll. It's mid-quarter and you're close. What do you do?|Keep up the work and ask for help on your toughest class~Relax, since you're close~Give up on your toughest class|Consistent effort to the finish.
A|Reflection|You got feedback that your essay was "unfocused." Best response?|Reread it, find where it wanders, and practice outlining next time~Decide you're bad at writing~Argue with the teacher|Feedback is an opportunity.
A|Perseverance|You're losing 0-3 at halftime. What's the gritty team talk?|"Let's fix one thing and win the next play."~"We already lost."~"It's the ref's fault."|Rebound one step at a time.
A|Dedication|Friends want to hang out every day, but you're training for the 5K. What's the move?|Keep your training days and hang out after or on rest days~Skip training this week~Drop your friends|!Balance, not giving up either one.
A|Reflection|You keep forgetting homework. What reflection helps most?|"When do I forget, and what system could fix it?"~"I'm just forgetful."~"Teachers give too much."|Use the challenge to improve.
A|Perseverance|Your art piece gets ripped right before the show. Best response?|Take a breath, repair it or show the sketch, and explain the story~Leave the show~Get mad at everyone nearby|Respond positively to the unexpected.
`,
  shifting: `
R|Perspectives|Before reacting to the new rule, you ask why it was made.||Perspectives: understand the situation.
R|Adjustments|Your field trip is canceled, so you plan a fun class activity instead.||Adjustments: change plans to fit new circumstances.
R|Frame of Mind|When the game gets rained out, you say, "OK, what can we do inside?"||Frame of Mind: solution-focused attitude.
R|Adjustments|Your partner is absent, so you change your part of the presentation.||Adjustments: changing your actions.
R|Perspectives|You look at the problem from your teammate's point of view.||Perspectives: seeking to understand.
R|Frame of Mind|Your seat changes, and you say, "Cool, I'll meet new people."||Frame of Mind: staying positive when conditions change.
R|Perspectives|Before choosing a new strategy, you list your options.||Perspectives: the options and strategies available.
R|Adjustments|The computer is down, so you switch to writing on paper.||Adjustments: changing contexts.
R|Frame of Mind|You hear "plans changed" and say, "Let's find plan B."||Frame of Mind: solution-focused.
R|Adjustments|You change your goal from "win" to "beat my best time" after an injury.||Adjustments: changing objectives.
U|Frame of Mind|Why does a solution-focused attitude help when plans change?|It moves your energy toward what you CAN do~It pretends nothing changed~It makes changes stop happening|Frame of mind shapes what happens next.
U|Perspectives|Why understand a situation before reacting to it?|You can choose a response that actually fits~Reacting fast is always best~Understanding wastes time|Perspectives first.
U|Adjustments|What's an example of adjusting your thinking?|Seeing a schedule change as a chance, not a disaster~Refusing to change~Complaining about it|Adjust thinking, behaviors, or actions.
U|Perspectives|Why list your options when something unexpected happens?|You'll see choices you might miss in the moment~One option is always enough~Options make it confusing|Know the strategies available.
U|Frame of Mind|Why is "This is ruined" an unhelpful thought?|It stops you from looking for a solution~It's always true~It helps you plan|Solution-focused beats stuck-focused.
U|Adjustments|Why might you change your goal instead of quitting?|A new goal keeps you moving when the old one isn't possible~Goals should never change~Quitting is easier|Adjust objectives, keep going.
U|Perspectives|Why ask "What's going on here?" when a friend acts differently?|It helps you understand before you judge~It's nosy~You shouldn't care|Seek to understand.
U|Frame of Mind|How can you stay positive without pretending everything is fine?|Admit it's hard, then focus on what you can do~Smile no matter what~Never talk about it|Real optimism is solution-focused.
U|Adjustments|Why is flexibility useful for teams?|Teams face changes, and flexible members help them adapt~It means you have no opinions~It's only for leaders|Adjusting helps the group.
U|Perspectives|A sub runs class differently than your teacher. Why try to understand their way?|You'll learn more and get along better~Subs are always wrong~It doesn't matter|Perspectives help you adapt.
A|Frame of Mind|Your class party is canceled because of a fire drill schedule change. What's the best response?|"That stinks. Can we ask about doing it Friday instead?"~"This school ruins everything."~Refuse to do any work today|Acknowledge it, then find a solution.
A|Adjustments|You studied for a multiple-choice test, but it's all short answers. What do you do?|Take a breath and use what you studied to explain in your own words~Leave it blank~Argue that it's unfair the whole period|Adjust your strategy in the moment.
A|Perspectives|Your best friend joined a new friend group. What's the most adaptable first step?|Talk to them about it and see what's going on~Assume they hate you~Make a new group to get back at them|Seek to understand first.
A|Frame of Mind|The rain cancels your outdoor game. Your team is grumpy. What do you say?|"Let's run plays in the gym and be extra ready next time."~"Today's pointless."~"Coach should have checked the weather."|Solution-focused leadership.
A|Adjustments|Your family is moving to a new school district next month. Which plan shows adaptability?|Look up the new school's clubs and plan to join one~Refuse to talk about it~Decide you won't make friends there|Adjust contexts and goals.
A|Perspectives|A new rule bans phones at lunch. Before complaining, what's a smart move?|Find out why the rule was made and what options there are~Hide your phone~Start a petition right away|!A petition can be fine, but understand the rule first.
A|Adjustments|Your group's presenter is out sick on presentation day. What do you do?|Split their slides and practice quickly together~Ask to present never~Read their slides with no prep and blame them|Adjust roles and actions.
A|Frame of Mind|You get placed in a class you didn't choose. What's the best mindset?|"What could I get out of this class?"~"This year is ruined."~"I'll just not try."|Solution-focused attitude.
A|Perspectives|Your sub wants things done a new way and you feel annoyed. What's the move?|Hear what the sub wants first, then try it~Tell them your teacher does it better~Ignore the instructions|!Your teacher's way might be better, but understand first.
A|Adjustments|Your bus is 30 minutes late and you'll miss the start of the quiz. What's the best move?|Tell the office, then ask the teacher calmly about making it up~Skip school~Run in and take whatever's left with no word|Adjust actions, communicate.
`,
  firewall: `
R|Safe Practices|"Win 10,000 Glimmer Coins! Log in with your password here →"|0|Never enter your password on a random link. Block it.
R|Respectful Language|A comment says: "nobody likes you lol"|1|Unkind messages get flagged or reported.
R|Reviews Content|"BREAKING: School canceled for the rest of the year!" from an account you've never heard of|2|Check before you share: is the source real?
R|Respectful Language|Your friend posts: "Great game today, everyone!"|3|Kind, true, and safe. Allow it.
R|Safe Practices|A stranger messages: "What school do you go to? What's your address?"|0|Never share personal info with strangers. Block.
R|Reviews Content|A video claims a new snack gives you superpowers.|2|Check claims before you believe or share.
R|Respectful Language|A group chat is making a mean meme about a classmate.|1|Flag it. Don't spread it.
R|Safe Practices|A pop-up says: "Your device has 13 viruses! Download this cleaner now!"|0|Fake warnings are a trap. Block.
R|Reviews Content|Your teacher posts the homework on the class site.|3|A trusted source. Allow.
R|Respectful Language|Someone comments: "Your drawing is awesome, how did you do the shading?"|3|Respectful and kind. Allow.
U|Safe Practices|Why use a different password for each account?||Safe Practices: if one leaks, the others stay safe.
U|Respectful Language|Why think before you type a reply to someone who made you mad?||Respectful Language: words online stick around and hurt.
U|Reviews Content|Why check who made a post before sharing it?||Reviews Content: responsible decisions about what to share.
U|Safe Practices|Why keep your location turned off in most apps?||Safe Practices: protecting personal information.
U|Reviews Content|Why might a photo online be misleading?||Reviews Content: images can be edited or taken out of context.
U|Respectful Language|Why is all caps and name-calling a problem in a group chat?||Respectful Language: tone matters online.
U|Safe Practices|Why log out of accounts on a shared school computer?||Safe Practices: managing your accounts.
U|Reviews Content|Why think about who might see a post in 5 years?||Reviews Content: your digital identity lasts.
U|Respectful Language|Why stand up for someone being teased online?||Respectful Language: your actions online affect others.
U|Safe Practices|Why not click links in messages from people you don't know?||Safe Practices: links can steal info or install harmful apps.
A|Reviews Content|A friend sends a funny but embarrassing photo of another student. "Share it!" they say.|1|!It's funny to them, not to the person in it. Flag it and don't share.
A|Safe Practices|A message from "Your School IT" asks you to confirm your password by replying.|0|!It sounds official, but real IT never asks for your password. Block.
A|Reviews Content|A post says "Phones banned in all US schools starting Monday!" with a news-looking logo.|2|!A news-looking logo isn't proof. Check a real news source.
A|Respectful Language|A classmate posts a bad singing video. Comments are getting mean. What do you do with the mean comments?|1|Flag or report them, and maybe leave a kind one.
A|Safe Practices|A game asks for permission to see your contacts and photos just to play.|0|!It wants way more than a game needs. Block it.
A|Reviews Content|Your squad's official account posts this week's score update.|3|A trusted source with real info. Allow.
A|Respectful Language|"Jk, but you're kind of the worst at this game"|1|!"Jk" doesn't undo the words. Flag it.
A|Safe Practices|A friend asks for your login "just to finish your level for you."|0|!Even friends shouldn't have your password. Block.
A|Reviews Content|An influencer says a supplement made them grow 3 inches in a week.|2|Check claims like this. It's probably an ad.
A|Respectful Language|A comment says: "I disagree with your opinion, but I see your point."|3|Respectful disagreement is OK. Allow.
`,
};

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_71_TraitCards = '';

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_71_TraitCards = 'b1085dbad9';
