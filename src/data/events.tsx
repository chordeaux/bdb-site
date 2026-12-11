import React from 'react';

export interface EventImage {
  /** Path under /public, e.g. "/events/bdb-gala/1.jpg" */
  src: string
  /** Short description of the photo, for screen readers */
  alt: string
}

export interface Event {
  slug: string
  title: string
  date: string
  location: string
  description: string
  body: React.ReactNode
  /**
   * Optional photo gallery shown below the body on the event page.
   * Put the files in public/events/<slug>/ and list them here.
   * Leave it out and the page shows no gallery.
   */
  images?: EventImage[]
}

export const Events: Event[] = [
  {
    slug: "ww26",
    title: "Welcome Week 2026",
    date: "August-September 2026",
    location: "Campus/Versailles/Paris",
    description: "The welcome weeks kicks off the year allowing new students to meet and bond with their seniors, and form strong connections from the get go. We also provide several events which allow new students to get accustomed with the campus, as well as the surrouding areas such as Versailles, and Paris.",
    body: (
      <>
        <p className="mb-6">
          New year, new faces, and one unforgettable week to kick it all off. 🎉 To welcome the new students from
          every bachelor, the BDB packed the start of the year with a full Welcome Week: the perfect way to make
          friends, meet the 2A, and feel at home on campus from day one.
        </p>
        <p className="mb-3">Here&apos;s what went down:</p>
        <ul className="mb-6 list-disc space-y-1 pl-6">
          <li>🏦 A guided visit of Société Générale</li>
          <li>👑 A day trip to Versailles</li>
          <li>🗺️ A treasure hunt to discover every corner of campus</li>
          <li>👨‍👩‍👧 A parents&apos; visit</li>
          <li>🍽️ A welcome dinner with the administration and some of the 2A</li>
          <li>🚌 A visit to Cergy for the AIDAMS students</li>
          <li>🎶 A chill party to break the ice</li>
          <li>🗼 A Paris trip with the BDI, followed by a party together</li>
          <li>⚽ A sports day</li>
          <li>🎬 An outdoor movie night</li>
          <li>📝 A prank exam (don&apos;t worry, it didn&apos;t count)</li>
          <li>🎲 A games night</li>
          <li>🏠 A res crawl party night</li>
          <li>💘 A blind date</li>
          <li>🍻 And to close it all, a night out at a bar in Paris</li>
        </ul>
        <p>
          A week of firsts, new friendships and memories that set the tone for the whole year. To everyone who
          joined us: welcome to the bachelor family. 💙
        </p>
      </>
    ),
  },
  {
    slug: "bdb-gala",
    title: "BDB Gala",
    date: "June 2026",
    location: "Chateau de Villiers",
    description:
      "The highlight of the year. A night at a chateau with fancy food, music, and good company for all bachelor students.",
    body: "The BDB Gala is the most anticipated event of the year. Set in a chateau, it's a night of fancy bites, great music, and unforgettable moments with your fellow bachelor students. Dress up and come ready to celebrate. Tickets are made available to all bachelor students in the weeks leading up to the event.",
  },
  {
    slug: "valentines",
    title: "Valentine's Roses",
    date: "February 2026",
    location: "Campus",
    description:
      "Personalized rose delivery. Is there someone you want to receive flowers? A friend, special someone, or professor? We got you covered.",
    body: "On Valentine's day, we give you the opportunity to send however many roses you like to anyone you want, along with a special message if you'd like, and we'll deliver it for you!",
  },
  {
    slug: "bachelor-assassin",
    title: "Bachelor Assassin",
    date: "May 2026",
    location: "Campus",
    description:
      "Every player gets assigned a secret target. You hunt them down and eliminate them with a water gun (which we provide). Once you do, you inherit their target. ",
    body: (
      <>
        {`
        May is coming. The year is ending. And we’re not letting it go out quietly 🤫

‼️ We’re launching a full-scale Senior Assassin for all bachelor students ‼️ 

Every player gets assigned a secret target. You hunt them down and eliminate them with a water gun (which we provide). Once you do, you inherit their target. 

And so on — until one bachelor is left standing.

No safe zones. No allies.  Trust no one.

2A → this is your last ride on campus. Leave in absolute glory 👑

1A → this is your chance to show the 2A who runs Gif now 🐐

The game kicks off early May, full rules and official start date coming very soon…

In the meantime, there’s only one thing to do :

🏆 On top of becoming a legend, the last one standing wins gift cards worth 40€ and 20€`
      .split("\n")
      .map((line, i) => <p key ={i}>{line}</p>)}
      </>
    )
  },
]
