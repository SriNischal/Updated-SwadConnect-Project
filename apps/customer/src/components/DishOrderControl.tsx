import { useState } from 'react';
import { Modal, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { restaurantById } from '../data/catalog';
import { useCustomer } from '../store/useCustomerStore';
import type { Dish, Restaurant } from '../types';
import { Img, VegMark, PhotoLabel } from './Bits';
import { Icon } from './Icon';

type Opts = { variant?: [string, number]; addons?: [string, number][] };

export function DishOrderControl({ dish, r, available=true }: { dish: Dish; r: Restaurant; available?:boolean }) {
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

  return <>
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
              {qty ? `ADD · ${qty} in cart` : <>ADD <Icon name="plus"/></>}
              {customizable && <span className="customize-note">Customisable</span>}
            </button>
          )}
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
  </>;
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
        <button className="btn go" onClick={() => onAdd({ variant, addons })}>
          Add item · {inr(total)}
        </button>
      }
    >
      <div className="customize-preview"><Img src={dish.img} alt=""/><div><div className="customize-diet"><VegMark diet={dish.diet}/><b>{dish.name}</b></div><p className="m">{dish.desc}</p><PhotoLabel source={dish.imageSource}/></div></div>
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
