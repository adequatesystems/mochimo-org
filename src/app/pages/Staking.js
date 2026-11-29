import { useEffect, useState } from 'react';
import { Box, Button, Container, Link, Stack, Typography } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';

import { scrollToTopNow } from '../component/ScrollToTop';
import { Reveal, GlassPanel, PageHero } from '../component/Section';
import { tokens, mono } from 'theme';

const TAWARA_RELEASES = 'https://github.com/adequatelimited/Tawara-wallet/releases/latest';
const TAWARA_MOBILE_RELEASES = 'https://github.com/adequatelimited/Tawara-mobile/releases/latest';
const STAKING_API = 'https://api.mochimo.org/stats/staking';
const STAKING_POOL = 'https://api.mochimo.org/stats/staking/pool'; // the same figures, readable
const REFRESH_MS = 60 * 1000;
// whole MCM from an nMCM string (the API's amounts), with thousands separators
function wholeMcm (nano) {
  const s = String(nano);
  return Number(s.length > 9 ? s.slice(0, -9) : '0').toLocaleString('en-US');
}

// a small nMCM amount (below 2^53) as MCM with the given decimal places
function mcmFixed (nano, places) {
  return (Number(nano) / 1e9).toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places });
}

function ago (iso) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!Number.isFinite(min)) return null;
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return `${h} hour${h === 1 ? '' : 's'} ago`;
}

// The staking totals from the ledger (api.mochimo.org/stats/staking), polled every
// minute. undefined until the first answer; null if the API could never be read. A
// later failure keeps the last figures, whose age the page shows.
function useStakingNow () {
  const [now, setNow] = useState(undefined);
  useEffect(() => {
    let live = true;
    let ctrl;
    const load = async () => {
      ctrl = new AbortController();
      try {
        const res = await fetch(STAKING_API, { signal: ctrl.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = await res.json();
        if (!d.ledger || !Array.isArray(d.tiers)) throw new Error('no ledger figures');
        const tiers = {};
        d.tiers.forEach(t => { tiers[t.tier] = { stakers: t.stakers, staked: wholeMcm(t.staked.value) }; });
        const next = {
          block: d.ledger.block_index,
          updated: d.ledger.last_updated,
          stakers: d.ledger.stakers,
          staked: wholeMcm(d.ledger.staked.value),
          percent: d.supply ? Number(d.supply.staked_percent).toFixed(1) : null,
          perBlock: d.emission ? mcmFixed(d.emission.staker_pool_base.value, 2) : null,
          tiers
        };
        if (live) setNow(next);
      } catch (e) {
        if (live && e.name !== 'AbortError') setNow(prev => (prev === undefined ? null : prev));
      }
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
      if (ctrl) ctrl.abort();
    };
  }, []);
  return now;
}

const tiers = [
  { tier: 0, lock: 'about 45 days', blocks: '65,536', weight: '1x' },
  { tier: 1, lock: 'about 3 months', blocks: '131,072', weight: '2x' },
  { tier: 2, lock: 'about 6 months', blocks: '262,144', weight: '3x' },
  { tier: 3, lock: 'about 1 year', blocks: '524,288', weight: '4x' },
  { tier: 4, lock: 'about 2 years', blocks: '1,048,576', weight: '5x' },
  { tier: 5, lock: 'about 4 years', blocks: '2,097,152', weight: '6x' }
];

function Block ({ title, children }) {
  return (
    <Box sx={{ mt: 5 }}>
      <Typography
        variant='h5'
        sx={{ fontSize: { xs: '1.25rem', md: '1.45rem' }, mb: 1.75, color: tokens.text }}
      >{title}
      </Typography>
      {children}
    </Box>
  );
}

function Body ({ children, sx }) {
  return (
    <Typography
      sx={{ color: tokens.textDim, lineHeight: 1.78, mb: 2, fontSize: '1rem', ...sx }}
    >{children}
    </Typography>
  );
}

function Strong ({ children }) {
  return <Box component='strong' sx={{ color: tokens.text }}>{children}</Box>;
}

function Bullets ({ items, numbered = false }) {
  return (
    <Box component={numbered ? 'ol' : 'ul'} sx={{ pl: 0, m: 0, listStyle: 'none', counterReset: 'step' }}>
      {items.map((item, i) => (
        <Box
          component='li' key={i}
          sx={{
            position: 'relative',
            pl: numbered ? 4.5 : 3.25,
            mb: 1.75,
            color: tokens.textDim,
            lineHeight: 1.75,
            counterIncrement: 'step',
            '&:before': numbered
              ? {
                  content: 'counter(step)',
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  border: `1px solid ${tokens.brand}`,
                  color: tokens.brand,
                  fontFamily: mono,
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }
              : {
                  content: '""',
                  position: 'absolute',
                  left: 4,
                  top: '0.62em',
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: tokens.brand
                }
          }}
        >{item}
        </Box>
      ))}
    </Box>
  );
}

function TierTable ({ live }) {
  // with the live columns, a phone drops the block counts (the lock is in "Locked for")
  const cell = { py: 1.25, px: live ? { xs: 0.75, sm: 1.5 } : 1.5, borderBottom: `1px solid ${tokens.line}`, textAlign: 'left' };
  const blocksCell = live ? { display: { xs: 'none', sm: 'table-cell' } } : {};
  const num = { ...cell, fontFamily: mono, textAlign: 'right', whiteSpace: 'nowrap' };
  const head = ['Tier', 'Locked for', 'Blocks (at least)', 'Stake weight'];
  return (
    <Box sx={{ overflowX: 'auto', my: 2 }}>
      <Box component='table' sx={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.95rem', color: tokens.textDim }}>
        <Box component='thead'>
          <Box component='tr'>
            {head.map(h => (
              <Box component='th' key={h} sx={{ ...cell, ...(h === head[2] ? blocksCell : {}), color: tokens.text, fontWeight: 600 }}>{h}</Box>
            ))}
            {live && ['Stakers', 'Staked MCM'].map(h => (
              <Box component='th' key={h} sx={{ ...cell, textAlign: 'right', color: tokens.text, fontWeight: 600 }}>{h}</Box>
            ))}
          </Box>
        </Box>
        <Box component='tbody'>
          {tiers.map(t => {
            const l = live && live[t.tier];
            return (
              <Box component='tr' key={t.tier}>
                <Box component='td' sx={{ ...cell, fontFamily: mono }}>{t.tier}</Box>
                <Box component='td' sx={cell}>{t.lock}</Box>
                <Box component='td' sx={{ ...cell, ...blocksCell, fontFamily: mono }}>{t.blocks}</Box>
                <Box component='td' sx={{ ...cell, fontFamily: mono, color: tokens.text }}>{t.weight}</Box>
                {live && <Box component='td' sx={num}>{l ? l.stakers.toLocaleString('en-US') : '-'}</Box>}
                {live && <Box component='td' sx={{ ...num, color: tokens.text }}>{l ? l.staked : '-'}</Box>}
              </Box>
            );
          })}
        </Box>
      </Box>
    </Box>
  );
}

function Stat ({ label, value }) {
  return (
    <Box sx={{ p: 2, border: `1px solid ${tokens.line}`, borderRadius: '12px', minWidth: 0 }}>
      <Typography
        component='p'
        sx={{ fontFamily: mono, fontSize: '0.625rem', letterSpacing: '0.14em', textTransform: 'uppercase', color: tokens.textFaint, lineHeight: 1.4 }}
      >{label}
      </Typography>
      <Typography
        component='p'
        sx={{ fontFamily: mono, fontSize: { xs: '1.15rem', md: '1.35rem' }, color: tokens.text, lineHeight: 1.3, mt: 0.75, overflowWrap: 'anywhere' }}
      >{value}
      </Typography>
    </Box>
  );
}

function StakingNow ({ now }) {
  if (now === undefined) {
    return <Body sx={{ mb: 0 }}>Loading the live figures.</Body>;
  }
  if (!now) {
    return <Body sx={{ mb: 0 }}>The live figures cannot be loaded right now.</Body>;
  }
  const when = ago(now.updated);
  return (
    <>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }, gap: 1.5, mb: 1.5 }}>
        <Stat label='Stakers' value={now.stakers.toLocaleString('en-US')} />
        <Stat label='MCM staked' value={now.staked} />
        {now.percent && <Stat label='Of all MCM' value={`${now.percent}%`} />}
        {now.perBlock && <Stat label='To stakers per block' value={`${now.perBlock} MCM`} />}
      </Box>
      <Typography sx={{ color: tokens.textFaint, fontSize: '0.875rem' }}>
        From the ledger at block {now.block.toLocaleString('en-US')}{when ? `, ${when}` : ''}.
        The figures by tier are in the table below.{' '}
        <Link href={STAKING_POOL} target='_blank' rel='noopener noreferrer'>Raw data</Link>
      </Typography>
    </>
  );
}

export default function Staking () {
  useEffect(() => scrollToTopNow(), []);
  const now = useStakingNow();

  return (
    <Container maxWidth='lg' sx={{ pb: { xs: 4, md: 8 } }}>
      <PageHero
        title='Staking MCM'
        lede='Lock MCM for a period you choose and earn a share of every block reward. Staking is built into the Mochimo protocol and works directly from the Tawara wallet.'
      />

      <Reveal delay={80}>
        <GlassPanel sx={{ p: { xs: 3, md: 5 }, maxWidth: 860 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 1 }}>
            <Button
              variant='contained' startIcon={<DownloadIcon />}
              href={TAWARA_RELEASES} target='_blank' rel='noopener noreferrer'
            >Tawara for desktop
            </Button>
            <Button
              variant='outlined' startIcon={<DownloadIcon />}
              href={TAWARA_MOBILE_RELEASES} target='_blank' rel='noopener noreferrer'
            >Tawara for Android
            </Button>
          </Stack>

          <Block title='Staking right now'>
            <StakingNow now={now} />
          </Block>

          <Block title='How staking works'>
            <Body>
              Since block 1,136,384, half of the reward of every block the
              validators finalize is paid to stakers. Each staker's share is
              proportional to their <Strong>stake weight</Strong>, compared with
              the weight of everyone else staking in that block:
            </Body>
            <Box
              sx={{
                my: 2.5,
                p: 2.25,
                borderRadius: '14px',
                border: '1px solid rgba(21,220,150,0.42)',
                background: 'rgba(21,220,150,0.08)',
                fontFamily: mono,
                color: tokens.text,
                textAlign: 'center',
                fontSize: { xs: '0.85rem', md: '1rem' }
              }}
            >stake weight = (staked MCM + accrued rewards) x (tier + 1)
            </Box>
            <Bullets
              items={[
                <>Rewards are credited to your address every block and <Strong>compound</Strong>: they count toward your weight for as long as the coins stay staked.</>,
                <>A longer lock earns more. The tier you choose sets your weight multiplier, from 1x to 6x.</>,
                <>Placeholder blocks, minted when the validators do not finalize a block in time, pay no staking rewards. Transaction fees go to the validators.</>,
                <>Stakes are paid in a fixed order every block, and any rounding remainder goes to the network's founder address.</>
              ]}
            />
          </Block>

          <Block title='Lock tiers'>
            <Body>
              When you stake you choose a tier. The lock lasts at least the number
              of blocks shown and ends at the next neogenesis block after that,
              so it may run up to 255 blocks longer. Times assume about one block
              a minute.
            </Body>
            <TierTable live={now && now.tiers} />
            <Body sx={{ mb: 0 }}>
              When the lock ends, your stake keeps earning at the same tier until
              you unstake or claim.
            </Body>
          </Block>

          <Block title='The rules'>
            <Bullets
              items={[
                <>The <Strong>minimum stake</Strong> is 500 MCM. It falls by 10 MCM every 65,536 blocks, to a floor of 10 MCM.</>,
                <>You can stake all of an address's balance or part of it. The rest stays spendable, and the address can still receive.</>,
                <>One stake per address, and no top-ups: to change the amount, unstake and stake again.</>,
                <>You cannot stake while the address has unclaimed staking rewards: claim them first.</>,
                <>Each staking transaction (stake, unstake or claim) costs the standard fee of 0.0000005 MCM.</>,
                <>Validator addresses cannot stake.</>
              ]}
            />
          </Block>

          <Block title='Unstaking and claiming'>
            <Bullets
              items={[
                <><Strong>Unstaking before the lock ends forfeits your accrued rewards.</Strong> They are split among the remaining stakers in that block. Your staked coins are returned to you, less the fee.</>,
                <>Unstaking after the lock ends returns your staked coins. Your rewards stay on the address until you claim them.</>,
                <>A claim after the lock ends releases your rewards into your spendable balance and also ends the stake. A claim while the lock still holds releases nothing and still costs the fee.</>
              ]}
            />
          </Block>

          <Block title='How to stake with Tawara'>
            <Bullets
              numbered
              items={[
                <>Download Tawara for your platform and create a wallet, or restore one from your recovery phrase. Fund an account with at least the minimum stake plus the fee.</>,
                <>Open <Strong>Stake</Strong> and choose the account to stake from. The page shows its spendable balance, any stake it holds, and the network's current minimum.</>,
                <>Enter the amount, or use <Strong>The most it can take</Strong>, and choose a lock tier.</>,
                <>Select <Strong>Review stake</Strong>. Tawara shows exactly what will be signed: the amount, the tier and its weight multiplier, and how long the coins stay locked.</>,
                <>Select <Strong>Sign &amp; submit</Strong>. Nothing is staked until you do. Once the next block includes it, the Stake page shows your stake, its tier, when the lock ends and the rewards it has earned.</>,
                <>To stop staking, open the Stake page and choose <Strong>Unstake</Strong>, or <Strong>Claim</Strong> after the lock ends. Tawara warns you before an unstake that would forfeit rewards.</>
              ]}
            />
          </Block>

          <Block title='Keep your recovery phrase safe'>
            <Body sx={{ mb: 0 }}>
              Tawara creates and encrypts your keys on your own device, and they
              never leave it. Staked coins stay at your own address, so your
              recovery phrase restores them along with the rest of the wallet.
              Tawara's source code is public:{' '}
              <Link href='https://github.com/adequatelimited/Tawara-wallet' target='_blank' rel='noopener noreferrer'>
                github.com/adequatelimited/Tawara-wallet <OpenInNewIcon sx={{ fontSize: '0.9rem', verticalAlign: 'middle' }} />
              </Link>
            </Body>
          </Block>
        </GlassPanel>
      </Reveal>
    </Container>
  );
}
