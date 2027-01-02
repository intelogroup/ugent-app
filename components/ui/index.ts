/**
 * UI primitives — the component layer of the design system (UI revamp
 * foundations). Later page PRs consume these instead of hand-rolling
 * buttons, cards, rows, figures, and loading states. Tokens live in
 * app/globals.css; the study and rulings live in
 * ~/workspace/ugent-readiness/UI-ELEMENTS.md.
 */
export { Button, type ButtonProps, type ButtonVariant, type ButtonSize } from './Button';
export { MarginMark } from './MarginMark';
export { Figure, type FigureProps } from './Figure';
export { StatBlock, type StatBlockProps } from './StatBlock';
export { Sparkline, type SparklineProps } from './Sparkline';
export { Row, type RowProps } from './Row';
export { Chip, type ChipProps, type ChipTone } from './Chip';
export { Tabs, type TabsProps, type TabItem } from './Tabs';
export {
  SegmentedControl,
  type SegmentedControlProps,
  type SegmentedOption,
} from './SegmentedControl';
export { Toggle, type ToggleProps } from './Toggle';
export { StatSkeleton, RowsSkeleton, ChartSkeleton, QuizSkeleton, SkeletonBlock } from './Skeleton';
