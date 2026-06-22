import { BarChart3, IndianRupee, Rocket, Sparkles, Users } from 'lucide-react';



const BENEFITS = [

  { icon: Users, text: 'Reach lakhs of hungry customers daily' },

  { icon: BarChart3, text: 'Real-time dashboard for orders & analytics' },

  { icon: Rocket, text: 'Go live in as little as 48 hours' },

  { icon: IndianRupee, text: 'Transparent payouts, no hidden charges' },

] as const;



const BrandingPanel = () => (

  <aside className="relative hidden h-full w-[40%] flex-col overflow-hidden bg-gradient-to-br from-primary via-[hsl(16,90%,52%)] to-secondary p-10 text-white md:flex">

    <div className="relative z-10">

      <div className="flex items-center gap-3">

        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/25 shadow-sm backdrop-blur">

          <Sparkles className="h-5 w-5 text-white" />

        </span>

        <div>

          <p className="font-heading text-xl font-bold leading-none text-white">ReserveBites</p>

          <p className="text-[10px] font-medium uppercase tracking-widest text-white/80">For Business</p>

        </div>

      </div>



      <h1 className="mt-12 font-heading text-3xl font-bold leading-tight text-white lg:text-4xl">

        Partner with ReserveBites

      </h1>

      <p className="mt-4 max-w-sm text-base leading-relaxed text-white/90">

        Join thousands of restaurants growing their business with us

      </p>



      <ul className="mt-10 space-y-5">

        {BENEFITS.map(({ icon: Icon, text }) => (

          <li key={text} className="flex items-start gap-4">

            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">

              <Icon className="h-5 w-5 text-white" />

            </span>

            <span className="pt-2 text-sm font-medium leading-snug text-white">{text}</span>

          </li>

        ))}

      </ul>

    </div>



    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72" aria-hidden>

      <div className="absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-white/15" />

      <div className="absolute bottom-8 left-1/4 h-32 w-32 rounded-full bg-white/20" />

      <div className="absolute -bottom-8 right-8 h-48 w-48 rounded-full bg-white/10" />

      <div className="absolute bottom-20 right-1/3 h-20 w-20 rounded-full bg-white/25" />

      <svg className="absolute bottom-0 right-0 h-40 w-40 opacity-40" viewBox="0 0 200 200">

        <path

          fill="currentColor"

          d="M40,120 Q80,60 120,100 T200,80 L200,200 L0,200 Z"

          className="text-white/25"

        />

      </svg>

    </div>

  </aside>

);



export default BrandingPanel;


