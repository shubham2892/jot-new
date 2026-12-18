const { createClient } = require('@supabase/supabase-js');
process.loadEnvFile();

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

const article = `The modern world is a miracle of connectivity, but it is also incredibly loud. We are constantly moving, constantly consuming, and constantly reacting. Between the endless streams of notifications, the demands of our daily work, and the sheer volume of information we process every single day, our minds are operating at maximum capacity. Yet, in the middle of all this noise, we still have moments of profound clarity.

These are the moments when a brilliant idea for a new project suddenly materializes while you are walking to the train. It is the sudden, elegant solution to a stubborn bug that has been bothering you for days, arriving just as you are making coffee. It is the perfect opening sentence for an essay you have been meaning to write, or a sudden realization about a personal goal. These thoughts are fragile. They are fleeting. And more often than not, they vanish just as quickly as they appear.

Why do we lose them? The answer is surprisingly simple. We lose them because capturing them takes too much effort.

For months, we kept running into the exact same frustrating problem. We would have a great idea, but the sheer friction of recording it caused the idea to evaporate. We would reach for our phones, unlock them, find the right app, wait for it to load, navigate through a maze of folders and tags, and finally tap the screen to start typing. By the time the keyboard appeared, the thought was gone. The context was lost. The spark had faded.

We would tell ourselves that we would remember it later. We would assume that if an idea was truly good, it would come back to us. But the harsh reality is that most of the time, it did not. The thought was gone forever, buried under the avalanche of the next hour's tasks and distractions.

This shared frustration is what brought us together to build Jot.

We are two cousins with very different backgrounds, separated by a generation in tech, but united by a shared love for building things.

Despite our differences in age, background, and perspective, we found ourselves complaining about the exact same thing. We were both losing our best ideas to the friction of modern productivity tools.

But in 2026, complaining about software feels like a missed opportunity. It has become incredibly easy to build software. The barriers to entry have never been lower, and the tools available to creators are more powerful than ever before. So, instead of settling for apps that did not work the way our brains worked, we decided to stop complaining and start creating the tools we actually wanted to use.

Jot is the result of that decision. But more importantly, Jot is just the first of many productivity tools we plan to build. This is not a one-off project or a weekend hackathon. It is the beginning of a long journey to rethink how we interact with our own thoughts.

For both of us, it is a crash course in learning marketing from scratch. We are builders, not marketers. We know how to write code, but we are learning how to tell a story, how to reach people, and how to explain why the things we build actually matter.

The core philosophy behind Jot is incredibly simple. Jot is an anti-app.

Most productivity tools today are complex, heavy systems. They are designed to be comprehensive workspaces. They require you to organize, tag, categorize, format, and structure your thoughts before you even write them down. They demand your attention and your cognitive load.

Jot does the exact opposite. It removes all friction and enables instant idea capture. When you open Jot, there is nothing between you and your thought. There are no folders to navigate, no tags to assign, and no formatting menus to distract you. You just write.

The goal of Jot is not to replace your complex systems. We know that Notion workspaces, Obsidian vaults, and detailed project management tools have their place. But those tools are for organizing thoughts you have already captured. Jot is for the capture itself. The goal is to preserve fleeting thoughts before they disappear, so you can organize them later when you actually have the time and the mental space to do so.

We believe that the time between a thought and its capture is the only metric that matters. If an app takes longer than a second to load, the thought is gone. Jot is designed to be as fast as your mind. It is a digital piece of scrap paper, always ready, always waiting.

Our larger vision is that Jot will help save millions of ideas across the world that would otherwise be lost to inaction. We want to empower people to capture their brilliance, no matter how small, silly, or fleeting it may seem in the moment. Because you never know which small thought will grow into your next big project, your next great essay, or your next life-changing decision.

This is just the beginning of our journey. We are excited to continue building tools that make people more thoughtful, productive, and creative. We are building the things we need, and we hope that by sharing them, we can help you capture the things you need, too.

If you have ever lost a great idea to a slow app, we invite you to follow our journey and try Jot. Let's stop losing our best thoughts.`;

async function seed() {
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/opal-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPAL_WEBHOOK_SECRET}`
      },
      body: JSON.stringify({
        title: 'The Friction of Thought: Why We Built Jot',
        excerpt: 'Two cousins, a generation apart in tech, set out to solve the oldest problem in the modern world: the ideas we lose because capturing them takes too long.',
        content: article,
        category: 'Journey'
      })
    });

    if (!response.ok) {
      const text = await response.text();
      console.error('Error inserting article:', response.status, text);
    } else {
      console.log('Article inserted successfully via webhook!');
    }
  } catch (error) {
    console.error('Fetch error:', error);
  }
}

seed();
