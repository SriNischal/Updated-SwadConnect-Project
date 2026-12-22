import { useState } from 'react';
import { Modal, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { restaurantById } from '../data/catalog';
import { useCustomer } from '../store/useCustomerStore';
import type { Dish, Restaurant } from '../types';
import { Img, VegMark } from './Bits';
import { FavouriteButton } from './FavouriteButton';

type Opts = { variant?: [string, number]; addons?: [string, number][] };

export function DishRow({ dish, r, available=true }: { dish: Dish; r: Restaurant; available?:boolean }) {
  const s = useCustomer();
  const toast = useToast();
  const [customize, setCustomize] = useState(false);
  const [conflict, setConflict] = useState<Opts | null>(null);
  const lines = s.cart.restaurantId === r.id ? s.cart.lines.filter((l) => l.dishId === dish.id) : [];
  const qty = lines.reduce((a, l) => a + l.qty, 0);
  const customizable = !!(dish.variants?.length || dish.addons?.length);

  const add = (opts?: Opts) => {
    if (!s.addToCart(r.id, dish, opts)) setConflict(opts ?? {});
    else toast(`${dish.name} added`);
  };

  return (
    <article className={`dish${dish.img ? '' : ' noimg'}`} id={dish.id} aria-label={dish.name}>
      <div className="g">
        <VegMark diet={dish.diet} />
        {dish.bestseller && <span className="besttag">★ BESTSELLER</span>}
        <div className="dish-title"><h4>{dish.name}</h4><FavouriteButton restaurantId={r.id} dishId={dish.id} name={dish.name} inline/></div>
        <b>{dish.variants ? `${inr(dish.variants[0][1])} onwards` : inr(dish.price)}</b>
        <p className="m" style={{ margin: '0.375rem 0 0', maxWidth: '35rem' }}>
          {dish.desc}
        </p>
        {dish.protein && <span className="ptag">{dish.protein} g protein</span>}
        {dish.kcal && (
          <span className="ptag" style={{ background: 'var(--panel2)', color: 'var(--mute)' }}>
            {dish.kcal} kcal
          </span>
        )}
        {dish.healthy && <span className="ptag">Healthy pick</span>}
      </div>
      <div className="pic">
        {dish.img && <Img src={dish.img} alt={dish.name} />}
        <div className="addwrap">
          {!available ? <button className="addbtn" disabled>Unavailable here</button> : qty && !customizable ? (
            <span className="stepper">
              <button aria-label={`Remove one ${dish.name}`} onClick={() => s.changeQty(lines[0].key, -1)}>
                −
              </button>
              {qty}
              <button aria-label={`Add one ${dish.name}`} onClick={() => s.changeQty(lines[0].key, 1)}>
                +
              </button>
            </span>
          ) : (
            <button className="addbtn" aria-label={`Add ${dish.name}`} onClick={() => (customizable ? setCustomize(true) : add())}>
              {qty ? `ADD · ${qty} in cart` : 'ADD'}
              {customizable && <div style={{ fontSize: '0.625rem', color: 'var(--mute)', fontWeight: 600 }}>customisable</div>}
            </button>
          )}
        </div>
      </div>

      {customize && (
        <CustomizeModal
          dish={dish}
          onClose={() => setCustomize(false)}
          onAdd={(o) => {
            setCustomize(false);
            add(o);
          }}
        />
      )}
      {conflict && (
        <Modal
          title="Replace cart items?"
          onClose={() => setConflict(null)}
          closeLabel="No"
          actions={
            <button
              className="btn"
              onClick={() => {
                s.replaceCartWith(r.id, dish, conflict);
                setConflict(null);
                toast('Cart updated');
              }}
            >
              Yes, start fresh
            </button>
          }
        >
          <p className="m">
            Your cart has dishes from {restaurantById(s.cart.restaurantId ?? '')?.name}. Do you want to discard them and add from {r.name}?
          </p>
        </Modal>
      )}
    </article>
  );
}

export function CustomizeModal({ dish, onClose, onAdd }: { dish: Dish; onClose: () => void; onAdd: (o: Opts) => void }) {
  const [variant, setVariant] = useState<[string, number] | undefined>(dish.variants?.[0]);
  const [addons, setAddons] = useState<[string, number][]>([]);
  const total = (variant ? variant[1] : dish.price) + addons.reduce((a, x) => a + x[1], 0);
  const toggle = (a: [string, number]) => setAddons((x) => (x.some((y) => y[0] === a[0]) ? x.filter((y) => y[0] !== a[0]) : [...x, a]));

  return (
    <Modal
      title={dish.name}
      onClose={onClose}
      actions={
        <button className="btn" onClick={() => onAdd({ variant, addons })}>
          Add item · {inr(total)}
        </button>
      }
    >
      {dish.variants && (
        <>
          <div className="lab" style={{ margin: '0.25rem 0 0.5rem' }}>
            Choose size
          </div>
          {dish.variants.map((v) => (
            <label key={v[0]} className={`opt${variant?.[0] === v[0] ? ' on' : ''}`}>
              <input type="radio" name="variant" checked={variant?.[0] === v[0]} onChange={() => setVariant(v)} style={{ width: 'auto' }} />
              <span className="g">{v[0]}</span>
              <b>{inr(v[1])}</b>
            </label>
          ))}
        </>
      )}
      {dish.addons && (
        <>
          <div className="lab" style={{ margin: '0.75rem 0 0.5rem' }}>
            Add-ons (optional)
          </div>
          {dish.addons.map((a) => (
            <label key={a[0]} className={`opt${addons.some((x) => x[0] === a[0]) ? ' on' : ''}`}>
              <input type="checkbox" checked={addons.some((x) => x[0] === a[0])} onChange={() => toggle(a)} style={{ width: 'auto' }} />
              <span className="g">{a[0]}</span>
              <b>+{inr(a[1])}</b>
            </label>
          ))}
        </>
      )}
    </Modal>
  );
}
