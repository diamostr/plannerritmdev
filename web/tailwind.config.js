const v = n => `rgb(var(--${n}) / <alpha-value>)`;
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{html,js}'],
  theme: {
    extend: {
      colors: {
        surface: v('surface'), card: v('card'), sidebar: v('sidebar'), subtle: v('subtle'),
        ink: v('ink'), muted: v('muted'), outline: v('outline'), line: v('line'),
        primary: v('primary'), 'on-primary': v('on-primary'), 'primary-c': v('primary-c'), 'on-primary-c': v('on-primary-c'),
        sage: '#7C9A82', lavender: '#A89CC8', peach: '#E8B4A0', sky: '#9DB8D3', sand: '#D9C29C',
        'sage-t': '#D9F9DD', 'lavender-t': '#F5EEFF', 'peach-t': '#FFEDE7', 'sky-t': '#E7F2FF', 'sand-t': '#FFEFD7',
        'on-sage-t': '#1B3624', 'on-lavender-t': '#342B4F', 'on-peach-t': '#49281A', 'on-sky-t': '#173348', 'on-sand-t': '#3C2E13',
        now: '#DE3730', danger: '#BA1A1A',
      },
      borderRadius: { sm: '6px', DEFAULT: '8px', md: '12px', lg: '16px', xl: '24px' },
      fontFamily: { sans: ['Manrope', 'system-ui', 'sans-serif'], mono: ['"Fragment Mono"', 'ui-monospace', 'monospace'] },
      fontSize: {
        'display': ['36px', { lineHeight: '44px', letterSpacing: '-0.5px', fontWeight: '700' }],
        'h1': ['24px', { lineHeight: '32px', letterSpacing: '-0.3px', fontWeight: '600' }],
        'h2': ['18px', { lineHeight: '26px', letterSpacing: '-0.2px', fontWeight: '600' }],
        'title': ['15px', { lineHeight: '22px', fontWeight: '600' }],
        'body': ['14px', { lineHeight: '21px' }],
        'sm2': ['13px', { lineHeight: '19px' }],
        'label': ['12px', { lineHeight: '16px', letterSpacing: '0.1px', fontWeight: '500' }],
      },
      boxShadow: { soft: '0 2px 12px rgba(0,0,0,0.04)', pop: '0 12px 40px rgba(20,20,30,0.14)' },
    },
  },
  plugins: [require('@tailwindcss/forms')({ strategy: 'class' }), require('@tailwindcss/container-queries')],
};
