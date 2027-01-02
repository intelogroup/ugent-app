import Link from 'next/link'
import { Newsreader } from 'next/font/google'
import { ArrowRightIcon } from '@heroicons/react/24/outline'
import UgentLogo from '@/components/UgentLogo'
import SocialProof from '@/components/SocialProof'
import HeaderActions from '@/components/landing/HeaderActions'
import HeroProduct from '@/components/landing/HeroProduct'
import { MarginMark } from '@/components/ui'
import styles from './landing.module.css'

const newsreader = Newsreader({
  subsets: ['latin'],
  variable: '--font-newsreader',
  display: 'swap',
})

export default function Home() {
  return (
    <main className={`${styles.page} ${newsreader.variable}`}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand} aria-label="Ugent home">
          <UgentLogo className={styles.logo} />
          <span>Ugent</span>
        </Link>

        <nav className={styles.nav} aria-label="Landing page navigation">
          <a href="#platform">Platform</a>
          <a href="#clea">Clea AI</a>
          <Link href="/pricing">Pricing</Link>
        </nav>

        <div className={styles.headerActions}>
          <HeaderActions />
        </div>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <h1>
            <span className={styles.heroTitleLead}>Pass your USMLE.</span>
            <span className={styles.heroTitleSecond}>
              Clea <span className={styles.heroTitleAccent}>shows you why.</span>
            </span>
          </h1>
          <p className={styles.heroLead}>
            A focused 19-week plan, with Clea explaining every miss.
          </p>
          <div className={styles.heroActions}>
            {/* Video-rules audit V3 (Rule 30): the hero CTA is the page's
                one primary action, so it wears the action blue; the ink
                pill survives as the secondary treatment lower down. */}
            <Link href="/auth/signup" className="btn-primary inline-flex items-center justify-center gap-2">Start studying free <ArrowRightIcon className="h-[17px] w-[17px]" strokeWidth={1.75} /></Link>
          </div>
          <div className={styles.heroSocialProof}>
            <SocialProof />
          </div>
        </div>

        <div className={styles.heroVisual}>
          <HeroProduct />
        </div>
      </section>

      <section className={styles.platform} id="platform">
        <div className={styles.platformShowcase}>
          <div className={styles.sectionIntro}>
            <h2>Know what to study next.</h2>
          </div>

          <div className={styles.curriculumPreview} aria-label="Example of a Ugent daily study plan">
            <div className={styles.previewHeader}>
              <strong>Week 8 of 19</strong>
              <span>Step 1 curriculum</span>
            </div>
            <div className={styles.previewProgress}><i /></div>
            <div className={styles.previewDay}>
              <strong>Today’s plan</strong>
              <span>3 blocks · 150 min</span>
            </div>
            <div className={styles.previewBlocks}>
              <div>
                <small>Reading</small>
                <strong>Review assigned resources</strong>
                <span>50 min</span>
              </div>
              <div>
                <small>Questions</small>
                <strong>Practice topic questions</strong>
                <span>50 min</span>
              </div>
              <div>
                <small>Review</small>
                <strong>Review missed concepts</strong>
                <span>50 min</span>
              </div>
            </div>
          </div>

          <div className={styles.planNote}>
            <MarginMark />
            <p>
              The refeeding question from the hero lands in a plan like this one:
              missed items re-enter as review blocks until they stop being missed.
            </p>
          </div>
        </div>
      </section>

      <section className={styles.cleaSection} id="clea">
        <div className={styles.cleaVisual}>
          <div className={styles.cleaPortrait}>
            <video
              src="/clea2-avatar-480p.mp4"
              poster="/clea2-avatar-photo.png"
              autoPlay
              muted
              loop
              playsInline
              aria-label="Clea, Ugent's AI tutor, in motion"
            />
          </div>
          <p className={styles.cleaCaption}>Clea in motion: the same avatar that tutors you live.</p>
        </div>
        <div className={styles.cleaCopy}>
          <h2>Talk through the concept until it clicks.</h2>
          <p>
            Ask her about the refeeding question above: why insulin pulls phosphate
            into cells, and why E is the answer. Out loud, in her voice, until it holds.
          </p>
          <Link href="/auth/signup" className={styles.darkCta}>Try Clea <ArrowRightIcon className="h-[17px] w-[17px]" strokeWidth={1.75} /></Link>
        </div>
      </section>

      <section className={styles.finalCta}>
        <div className={styles.finalMark}>
          <MarginMark />
        </div>
        <h2>Give every study hour a purpose.</h2>
        <p>Start free and your first 50-minute block is already planned, beginning with the questions you are most likely to miss.</p>
        <div>
          <Link href="/auth/signup" className={styles.lightCta}>Start studying free <ArrowRightIcon className="h-[18px] w-[18px]" strokeWidth={1.75} /></Link>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={styles.footerMain}>
          <div className={styles.footerBrand}>
            <Link href="/" className={styles.brand}><UgentLogo className={styles.logo} /><span>Ugent</span></Link>
            <p>A focused curriculum, contextual tutoring, and clear progress for USMLE Step 1.</p>
          </div>

          <nav className={styles.footerNav} aria-label="Footer navigation">
            <div>
              <strong>Product</strong>
              <a href="#platform">Platform</a>
              <a href="#clea">Clea AI</a>
              <Link href="/pricing">Pricing</Link>
              <Link href="/curriculum">Curriculum</Link>
            </div>
            <div>
              <strong>Account</strong>
              <Link href="/auth/signup">Create account</Link>
              <Link href="/auth/login">Sign in</Link>
            </div>
            <div>
              <strong>Legal</strong>
              <Link href="/terms">Terms</Link>
              <Link href="/privacy">Privacy</Link>
            </div>
          </nav>
        </div>

        <div className={styles.footerBottom}>
          <span>© {new Date().getFullYear()} Ugent. All rights reserved.</span>
          <span>Built for focused USMLE Step 1 preparation.</span>
        </div>
      </footer>
    </main>
  )
}
