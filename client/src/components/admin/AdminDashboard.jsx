import BannerManager from './BannerManager';
import StaffManager from './StaffManager';
import ZuxuCustomRequests from './ZuxuCustomRequests';
import ChargesSettings from './ChargesSettings';
import KitchenStatusCard from './KitchenStatusCard';
import OrderHistoryControls from './OrderHistoryControls';
import HostelAvailabilityPicker from './HostelAvailabilityPicker';
import UsersManager from './UsersManager';
import MenuOrderManager from './MenuOrderManager';
import KitchenPlan from './KitchenPlan';
import TrackingAdManager from './TrackingAdManager';
import CategoryCirclesManager from './CategoryCirclesManager';
import EmailSettings from './EmailSettings';
import WinterThemeCard from './WinterThemeCard';
import OrderItemDetails from '../orders/OrderItemDetails';
import OrderStatusTabs, {
  ORDER_BUCKETS,
  countOrders,
  filterOrders,
  sortForFilter,
} from '../orders/OrderStatusTabs';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  Edit2,
  ImagePlus,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  X,
  Upload,
  AlertCircle,
  Check,
  Users,
  Mail,
} from 'lucide-react';

import { api } from '../../services/api';
import { useOrder } from '../../context/OrderContext';
import { pushBackStep, useBackStep } from '../../utils/backNavigation';
import PriceOptionsEditor, {
  toPriceOptionRows,
  cleanPriceOptions,
} from './PriceOptionsEditor';

const EMPTY_PRICE_OPTIONS = { variants: [], addons: [] };

// "Today, 7:42 pm" / "Yesterday, 11:05 pm" / "3 Dec 2026, 9:10 pm"
function formatOrderDateTime(value) {
  if (!value) return 'Time not known';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time not known';

  const time = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return `Today, ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`;

  const day = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${day}, ${time}`;
}


// ============================================================
// IMAGE COMPRESSION
// ============================================================

const compressImage = (file) => {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No image selected.'));
      return;
    }

    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select an image file.'));
      return;
    }

    const reader = new FileReader();

    reader.onload = (event) => {
      const img = new Image();

      img.onload = () => {
        const MAX_SIZE = 1000;

        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_SIZE) {
            height = Math.round((height * MAX_SIZE) / width);
            width = MAX_SIZE;
          }
        } else {
          if (height > MAX_SIZE) {
            width = Math.round((width * MAX_SIZE) / height);
            height = MAX_SIZE;
          }
        }

        const canvas = document.createElement('canvas');

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');

        if (!ctx) {
          reject(new Error('Could not process image.'));
          return;
        }

        // Smoother resizing = less blur
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        const compressedImage = canvas.toDataURL(
          'image/jpeg',
          0.85
        );

        resolve(compressedImage);
      };

      img.onerror = () => {
        reject(new Error('Could not process image.'));
      };

      img.src = event.target.result;
    };

    reader.onerror = () => {
      reject(new Error('Could not read image.'));
    };

    reader.readAsDataURL(file);
  });
};


// ============================================================
// HELPERS
// ============================================================

const isBhelProduct = (product) => {
  if (!product) return false;

  const name = product.name?.toLowerCase() || '';

  return (
    product.categoryId === 'bhel' ||
    name.includes('bhel')
  );
};


const isFullBhel = (product) => {
  const name = product?.name?.toLowerCase() || '';

  return name.includes('full');
};


const getBhelAvailableQuantity = (product, sharedQuantity) => {
  const quantity = Number(sharedQuantity || 0);

  if (isFullBhel(product)) {
    return quantity;
  }

  return quantity * 2;
};


const getNormalStock = (product) => {
  return Number(product?.stockQuantity ?? 0);
};


// ============================================================
// COMPONENT
// ============================================================

export default function AdminDashboard({
  onBack,
  onSwitchToCustomer,
}) {
  const {
    orders,
    updateOrderStatus,
    fetchOrders,
  } = useOrder();

  const [activeTab, setActiveTabState] = useState('orders');

  // Switching tabs adds a Back step (phone Back → previous tab).
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  const setActiveTab = useCallback((tab) => {
    const previous = activeTabRef.current;
    if (previous === tab) return;
    pushBackStep(() => setActiveTabState(previous));
    setActiveTabState(tab);
  }, []);

  // Chefs the admin can give an order to (active chef accounts)
  const [chefs, setChefs] = useState([]);
  const [assigningOrderId, setAssigningOrderId] = useState(null);

  const [products, setProducts] = useState([]);

  const [loadingProducts, setLoadingProducts] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [stockDrafts, setStockDrafts] = useState({});

  const [bhelHalfDraft, setBhelHalfDraft] = useState(null);

  const [savingStockId, setSavingStockId] = useState(null);

  const [savingBhelStock, setSavingBhelStock] =
    useState(false);

  const [statusSavingId, setStatusSavingId] =
    useState(null);

  const [deletingProductId, setDeletingProductId] =
    useState(null);


  // ==========================================================
  // ADD PRODUCT
  // ==========================================================

  const [showAddProduct, setShowAddProduct] =
    useState(false);

  const [creatingProduct, setCreatingProduct] =
    useState(false);

  const [newProduct, setNewProduct] = useState({
    name: '',
    price: '',
    categoryId: 'snacks',
    description: '',
    imageUrl: '',
    images: [],
    isCooked: false,
    allowsSpiceCustomization: false,
    isAvailable: true,
    priceOptions: EMPTY_PRICE_OPTIONS,
    availableHostels: [],
  });

  const [newImageLoading, setNewImageLoading] =
    useState(false);


  // ==========================================================
  // EDIT PRODUCT
  // ==========================================================

  const [editingProduct, setEditingProduct] =
    useState(null);

  const [editForm, setEditForm] = useState({
    name: '',
    price: '',
    imageUrl: '',
    images: [],
    description: '',
    isAvailable: true,
    priceOptions: EMPTY_PRICE_OPTIONS,
    availableHostels: [],
  });

  const [editSaving, setEditSaving] =
    useState(false);

  const [editImageLoading, setEditImageLoading] =
    useState(false);

  // Phone Back button closes the product popups first.
  useBackStep(Boolean(editingProduct), () => setEditingProduct(null));
  useBackStep(showAddProduct, () => setShowAddProduct(false));


  // ==========================================================
  // TOAST
  // ==========================================================

  const [toast, setToast] = useState(null);


  // ==========================================================
  // FETCH PRODUCTS
  // ==========================================================

  const fetchProducts = async () => {
    try {
      const response = await api.getProducts();

      if (response?.data) {
        setProducts(response.data);
      }
    } catch (error) {
      console.error(
        'Could not fetch products:',
        error
      );

      showToast(
        'error',
        error.message || 'Could not load products'
      );
    } finally {
      setLoadingProducts(false);
    }
  };


  // ==========================================================
  // TOAST
  // ==========================================================

  const showToast = (type, message) => {
    setToast({
      type,
      message,
    });

    setTimeout(() => {
      setToast(null);
    }, 3000);
  };


  // ==========================================================
  // INITIAL LOAD
  // ==========================================================

  useEffect(() => {
    fetchProducts();
    fetchOrders();
  }, []);


  // ==========================================================
  // CHEFS (for "send this order to a chef")
  // ==========================================================

  const fetchChefs = async () => {
    try {
      const response = await api.getStaffAccounts();
      setChefs(
        (response?.data || []).filter(
          (account) => account.role === 'CHEF' && account.is_active
        )
      );
    } catch (error) {
      console.warn('Could not load chefs:', error.message);
    }
  };

  useEffect(() => {
    fetchChefs();
    const interval = setInterval(fetchChefs, 60000);
    return () => clearInterval(interval);
  }, []);

  const handleAssignChef = async (order, chefId) => {
    try {
      setAssigningOrderId(order.id);
      const response = await api.assignOrderChef(order.id, chefId || null);
      await fetchOrders();
      showToast('success', response?.message || 'Chef updated ✓');
    } catch (error) {
      showToast('error', error.message || 'Could not assign the chef');
    } finally {
      setAssigningOrderId(null);
    }
  };


  // ==========================================================
  // AUTO REFRESH
  // ==========================================================

  useEffect(() => {
    const interval = setInterval(() => {
      fetchProducts();
      fetchOrders();
    }, 4000);

    return () => clearInterval(interval);
  }, []);


  // ==========================================================
  // MANUAL REFRESH
  // ==========================================================

  const handleRefresh = async () => {
    try {
      setRefreshing(true);

      await Promise.all([
        fetchProducts(),
        fetchOrders(),
      ]);

      showToast(
        'success',
        'Dashboard refreshed ✓'
      );
    } catch (error) {
      showToast(
        'error',
        'Could not refresh dashboard'
      );
    } finally {
      setRefreshing(false);
    }
  };


  // ==========================================================
  // PRODUCT GROUPS
  // ==========================================================

  const bhelProducts = useMemo(() => {
    return products.filter(isBhelProduct);
  }, [products]);


  const zuxuProducts = useMemo(() => {
  return products.filter(
    (product) =>
      product.storeId === 'store-zuxu' ||
      product.categoryId === 'zuxu'
  );
}, [products]);

// Bhook_Lgi menu (Bhel + other food), in the order customers see it
const menuProducts = useMemo(() => {
  return products.filter(
    (product) =>
      product.storeId !== 'store-zuxu' &&
      String(product.categoryId || '').toLowerCase() !== 'zuxu'
  );
}, [products]);

const normalProducts = useMemo(() => {
  return products.filter(
    (product) =>
      !isBhelProduct(product) &&
      product.storeId !== 'store-zuxu' &&
      String(product.categoryId || '').toLowerCase() !== 'zuxu'
  );
}, [products]);


  // ==========================================================
  // BHEL SHARED STOCK
  // ==========================================================

  const bhelHalfStock = useMemo(() => {
    const bhel = bhelProducts[0];

    if (!bhel) return 0;

    return Number(
      bhel.stockHalfUnits ?? 0
    );
  }, [bhelProducts]);


  const currentBhelHalfStock =
    bhelHalfDraft !== null
      ? Number(bhelHalfDraft)
      : bhelHalfStock;


  // ==========================================================
  // ORDER STATS
  // ==========================================================

  const activeOrders = orders.filter(
    (order) =>
      order.status !== 'delivered' &&
      order.status !== 'cancelled'
  );


  // Orders tab: which step of the pipeline is shown.
  // Starts on "To accept" when new orders are waiting.
  const [orderFilter, setOrderFilter] = useState('active');
  const pickedOrderFilter = useRef(false);

  useEffect(() => {
    if (pickedOrderFilter.current || orders.length === 0) return;
    pickedOrderFilter.current = true;
    if (countOrders(orders, 'to_accept') > 0) setOrderFilter('to_accept');
  }, [orders]);

  const shownOrders = sortForFilter(filterOrders(orders, orderFilter), orderFilter);


  // ==========================================================
  // TODAY'S BUSINESS DATA
  // ==========================================================

  const todayOrders = useMemo(() => {
    const now = new Date();

    return orders.filter((order) => {
      if (!order.createdAt) return false;

      const orderDate = new Date(order.createdAt);

      return (
        orderDate.getDate() === now.getDate() &&
        orderDate.getMonth() === now.getMonth() &&
        orderDate.getFullYear() === now.getFullYear()
      );
    });
  }, [orders]);


  const validTodayOrders = useMemo(() => {
    return todayOrders.filter(
      (order) => order.status !== 'cancelled'
    );
  }, [todayOrders]);


  const todayRevenue = useMemo(() => {
    return validTodayOrders.reduce(
      (sum, order) =>
        sum + Number(order.total || 0),
      0
    );
  }, [validTodayOrders]);


  const todayItemsSold = useMemo(() => {
    return validTodayOrders.reduce(
      (sum, order) =>
        sum +
        (order.items || []).reduce(
          (itemSum, item) =>
            itemSum + Number(item.quantity || 0),
          0
        ),
      0
    );
  }, [validTodayOrders]);


  const todayDeliveryFees = useMemo(() => {
    return validTodayOrders.reduce(
      (sum, order) =>
        sum + Number(order.deliveryFee || 0),
      0
    );
  }, [validTodayOrders]);


  const todayAverageOrder = useMemo(() => {
    if (validTodayOrders.length === 0) {
      return 0;
    }

    return todayRevenue / validTodayOrders.length;
  }, [todayRevenue, validTodayOrders]);


  const todayCancelledOrders = useMemo(() => {
    return todayOrders.filter(
      (order) => order.status === 'cancelled'
    ).length;
  }, [todayOrders]);


  const todayDeliveredOrders = useMemo(() => {
    return todayOrders.filter(
      (order) => order.status === 'delivered'
    ).length;
  }, [todayOrders]);


  const todayActiveOrders = useMemo(() => {
    return todayOrders.filter(
      (order) =>
        order.status !== 'delivered' &&
        order.status !== 'cancelled'
    ).length;
  }, [todayOrders]);


  // ==========================================================
  // NORMAL STOCK SAVE
  // ==========================================================

  const handleSaveStock = async (product) => {
    const quantity = Number(
      stockDrafts[product.id] ??
      product.stockQuantity ??
      0
    );

    if (
      !Number.isInteger(quantity) ||
      quantity < 0
    ) {
      showToast(
        'error',
        'Enter a valid stock quantity'
      );

      return;
    }

    try {
      setSavingStockId(product.id);

      const response =
        await api.updateProduct(
          product.id,
          {
            stockQuantity: quantity,
            isAvailable: quantity > 0,
          }
        );

      if (!response?.data) {
        throw new Error(
          'Stock update failed'
        );
      }

      setProducts((previous) =>
        previous.map((item) =>
          item.id === product.id
            ? response.data
            : item
        )
      );

      setStockDrafts((previous) => {
        const next = {
          ...previous,
        };

        delete next[product.id];

        return next;
      });

      showToast(
        'success',
        `${product.name} stock saved ✓`
      );
    } catch (error) {
      console.error(
        'STOCK UPDATE ERROR:',
        error
      );

      showToast(
        'error',
        error.message ||
          'Could not save stock'
      );
    } finally {
      setSavingStockId(null);
    }
  };


  // ==========================================================
  // BHEL STOCK SAVE
  // ==========================================================

  const handleSaveBhelStock = async () => {
    const quantity = Number(
      currentBhelHalfStock
    );

    if (
      !Number.isInteger(quantity) ||
      quantity < 0
    ) {
      showToast(
        'error',
        'Enter a valid Bhel quantity'
      );

      return;
    }

    if (!bhelProducts.length) {
      showToast(
        'error',
        'No Bhel products found'
      );

      return;
    }

    try {
      setSavingBhelStock(true);

      /*
       * Bhel uses shared stock.
       *
       * 1 shared stock =
       * 1 Full Bhel
       * OR
       * 2 Half Bhel.
       */

      for (const product of bhelProducts) {
        await api.updateProduct(
          product.id,
          {
            stockHalfUnits: quantity,
            isAvailable: quantity > 0,
          }
        );
      }

      await fetchProducts();

      setBhelHalfDraft(null);

      showToast(
        'success',
        `Bhel shared stock saved: ${quantity} ✓`
      );
    } catch (error) {
      console.error(
        'BHEL STOCK ERROR:',
        error
      );

      showToast(
        'error',
        error.message ||
          'Could not save Bhel stock'
      );
    } finally {
      setSavingBhelStock(false);
    }
  };


  // ==========================================================
  // OPEN EDIT PRODUCT
  // ==========================================================

  const handleEditProduct = (product) => {
    setEditingProduct(product);

    setEditForm({
      name: product.name || '',
      price: String(
        product.price ?? ''
      ),
      imageUrl: product.imageUrl || '',
      images: Array.isArray(product.images) && product.images.length
        ? product.images.slice(0, 5)
        : (product.imageUrl ? [product.imageUrl] : []),
      description:
        product.description || '',
      isAvailable:
        product.isAvailable !== false,
      priceOptions: toPriceOptionRows(product),
      availableHostels: Array.isArray(product.availableHostels) ? product.availableHostels : [],
      prepTimeMinutes: product.prepTimeMinutes ? String(product.prepTimeMinutes) : '',
    });
  };


  // ==========================================================
  // EDIT GALLERY IMAGE
  // ==========================================================

  const handleEditImageChange = async (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;

    // Every product (Bhook_Lgi and Zuxu) can have up to 5 photos —
    // customers see them as a gallery on the product page.
    const multiPhoto = true;
    const currentImages = Array.isArray(editForm.images) ? editForm.images : [];
    const allowedFiles = multiPhoto ? files.slice(0, Math.max(0, 5 - currentImages.length)) : files.slice(0, 1);

    if (multiPhoto && files.length > allowedFiles.length) {
      showToast('error', 'A product can have a maximum of 5 images');
    }

    if (!allowedFiles.length) {
      event.target.value = '';
      return;
    }

    try {
      setEditImageLoading(true);
      const compressedImages = await Promise.all(allowedFiles.map(compressImage));
      setEditForm((previous) => {
        const existing = Array.isArray(previous.images) ? previous.images : [];
        const images = multiPhoto
          ? [...existing, ...compressedImages].slice(0, 5)
          : compressedImages;
        return { ...previous, images, imageUrl: images[0] || '' };
      });
      showToast('success', 'Image(s) selected ✓');
    } catch (error) {
      showToast('error', error.message || 'Could not process image');
    } finally {
      setEditImageLoading(false);
      event.target.value = '';
    }
  };

  const handleRemoveEditImage = (index) => {
    setEditForm((previous) => {
      const images = (previous.images || []).filter((_, i) => i !== index);
      return { ...previous, images, imageUrl: images[0] || '' };
    });
  };


  // ==========================================================
  // NEW PRODUCT GALLERY IMAGE
  // ==========================================================

  const handleNewImageChange = async (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;

    // Every product can have up to 5 photos (gallery).
    const multiPhoto = true;
    const currentImages = Array.isArray(newProduct.images) ? newProduct.images : [];
    const allowedFiles = multiPhoto ? files.slice(0, Math.max(0, 5 - currentImages.length)) : files.slice(0, 1);

    if (multiPhoto && files.length > allowedFiles.length) {
      showToast('error', 'A product can have a maximum of 5 images');
    }

    if (!allowedFiles.length) {
      event.target.value = '';
      return;
    }

    try {
      setNewImageLoading(true);
      const compressedImages = await Promise.all(allowedFiles.map(compressImage));
      setNewProduct((previous) => {
        const existing = Array.isArray(previous.images) ? previous.images : [];
        const images = multiPhoto
          ? [...existing, ...compressedImages].slice(0, 5)
          : compressedImages;
        return { ...previous, images, imageUrl: images[0] || '' };
      });
      showToast('success', 'Image(s) selected ✓');
    } catch (error) {
      showToast('error', error.message || 'Could not process image');
    } finally {
      setNewImageLoading(false);
      event.target.value = '';
    }
  };

  const handleRemoveNewImage = (index) => {
    setNewProduct((previous) => {
      const images = (previous.images || []).filter((_, i) => i !== index);
      return { ...previous, images, imageUrl: images[0] || '' };
    });
  };


  // ==========================================================
  // SAVE PRODUCT EDIT
  // ==========================================================

  const handleSaveProductEdit =
    async () => {
      if (!editingProduct) return;

      const name =
        editForm.name.trim();

      const price =
        Number(editForm.price);

      if (!name) {
        showToast(
          'error',
          'Product name is required'
        );

        return;
      }

      if (
        Number.isNaN(price) ||
        price < 0
      ) {
        showToast(
          'error',
          'Enter a valid price'
        );

        return;
      }

      // Sizes & extras (Bhook_Lgi food only; Zuxu keeps its own variants)
      const isZuxuEdit = editingProduct.categoryId === 'zuxu';
      const priceOptions = isZuxuEdit
        ? null
        : cleanPriceOptions(editForm.priceOptions || EMPTY_PRICE_OPTIONS);

      if (priceOptions?.error) {
        showToast('error', priceOptions.error);
        return;
      }

      try {
        setEditSaving(true);

        const response =
          await api.updateProduct(
            editingProduct.id,
            {
              name,
              price,
              imageUrl:
                editForm.images?.[0] || editForm.imageUrl,
              images: (editForm.images || []).length
                ? (editForm.images || []).slice(0, 5)
                : (editForm.imageUrl ? [editForm.imageUrl] : []),
              description:
                editForm.description,
              isAvailable:
                editForm.isAvailable,
              // Shown to the customer as the estimated time once the
              // kitchen accepts their order ('' = not set).
              prepTimeMinutes: editForm.prepTimeMinutes ? Number(editForm.prepTimeMinutes) : null,
              ...(priceOptions
                ? {
                    variants: priceOptions.variants,
                    addons: priceOptions.addons,
                    availableHostels: editForm.availableHostels || [],
                  }
                : {}),
            }
          );

        if (!response?.data) {
          throw new Error(
            'Product update failed'
          );
        }

        setProducts((previous) =>
          previous.map((product) =>
            product.id ===
            editingProduct.id
              ? response.data
              : product
          )
        );

        setEditingProduct(null);

        showToast(
          'success',
          `${response.data.name} updated successfully ✓`
        );

        await fetchProducts();
      } catch (error) {
        console.error(
          'PRODUCT UPDATE ERROR:',
          error
        );

        showToast(
          'error',
          error.message ||
            'Could not update product'
        );
      } finally {
        setEditSaving(false);
      }
    };


  // ==========================================================
  // CREATE PRODUCT
  // ==========================================================

  const handleCreateProduct =
    async () => {
      const name =
        newProduct.name.trim();

      const price =
        Number(newProduct.price);

      if (!name) {
        showToast(
          'error',
          'Product name is required'
        );

        return;
      }

      if (
        Number.isNaN(price) ||
        price < 0
      ) {
        showToast(
          'error',
          'Enter a valid price'
        );

        return;
      }

      const isZuxuNew = newProduct.categoryId === 'zuxu';
      const newPriceOptions = isZuxuNew
        ? null
        : cleanPriceOptions(newProduct.priceOptions || EMPTY_PRICE_OPTIONS);

      if (newPriceOptions?.error) {
        showToast('error', newPriceOptions.error);
        return;
      }

      try {
        setCreatingProduct(true);

        const response =
          await api.createProduct({
            name,
            price,
            storeId:
  newProduct.categoryId === 'zuxu'
    ? 'store-zuxu'
    : 'store-bhook-lgi',

productType:
  newProduct.categoryId === 'zuxu'
    ? 'handmade'
    : 'food',
            categoryId:
              newProduct.categoryId ||
              'snacks',

            description:
              newProduct.description ||
              '',

            imageUrl:
              newProduct.images?.[0] || newProduct.imageUrl || '',
            images: (newProduct.images || []).length
              ? (newProduct.images || []).slice(0, 5)
              : (newProduct.imageUrl ? [newProduct.imageUrl] : []),


              storeId: newProduct.storeId,
productType:
  newProduct.storeId === 'store-zuxu' ? 'handmade' : 'food',

            isCooked:
              Boolean(
                newProduct.isCooked
              ),

            allowsSpiceCustomization:
              Boolean(
                newProduct.allowsSpiceCustomization
              ),

            isAvailable:
              Boolean(
                newProduct.isAvailable
              ),

            prepTimeMinutes: newProduct.prepTimeMinutes ? Number(newProduct.prepTimeMinutes) : null,

            ...(newPriceOptions
              ? {
                  variants: newPriceOptions.variants,
                  addons: newPriceOptions.addons,
                  availableHostels: newProduct.availableHostels || [],
                }
              : {}),

            // Zuxu items use normal stock. Start with 10 available
            // so a newly created item is visible in the Zuxu storefront.
            ...(newProduct.categoryId === 'zuxu'
              ? { stockQuantity: 10 }
              : {}),
          });

        if (!response?.data) {
          throw new Error(
            'Product creation failed'
          );
        }

        setProducts((previous) => [
          ...previous,
          response.data,
        ]);

        

        setNewProduct({
          name: '',
          price: '',
          categoryId: 'snacks',
          description: '',
          imageUrl: '',
          images: [],
          isCooked: false,
          allowsSpiceCustomization: false,
          isAvailable: true,
          priceOptions: EMPTY_PRICE_OPTIONS,
          availableHostels: [],
        });

        setShowAddProduct(false);

        showToast(
          'success',
          `${response.data.name} created successfully ✓`
        );

        await fetchProducts();
      } catch (error) {
        console.error(
          'CREATE PRODUCT ERROR:',
          error
        );

        showToast(
          'error',
          error.message ||
            'Could not create product'
        );
      } finally {
        setCreatingProduct(false);
      }
    };

    


  // ==========================================================
  // DELETE PRODUCT
  // ==========================================================

  const handleDeleteProduct =
    async (product) => {
      const confirmed =
        window.confirm(
          `Delete "${product.name}"?`
        );

      if (!confirmed) return;

      try {
        setDeletingProductId(
          product.id
        );

        await api.deleteProduct(
          product.id
        );

        setProducts((previous) =>
          previous.filter(
            (item) =>
              item.id !== product.id
          )
        );

        showToast(
          'success',
          `${product.name} deleted ✓`
        );
      } catch (error) {
        console.error(
          'DELETE ERROR:',
          error
        );

        showToast(
          'error',
          error.message ||
            'Could not delete product'
        );
      } finally {
        setDeletingProductId(null);
      }
    };


  // ==========================================================
  // ORDER STATUS
  // ==========================================================

  const handleOrderStatusChange =
    async (
      orderId,
      newStatus
    ) => {
      try {
        setStatusSavingId(orderId);

        await updateOrderStatus(
          orderId,
          newStatus
        );

        /*
         * When order becomes accepted,
         * backend deducts stock.
         *
         * Refresh products immediately
         * so admin sees new quantity.
         */

        await Promise.all([
          fetchOrders(),
          fetchProducts(),
        ]);

        showToast(
          'success',
          `Order moved to ${formatStatus(
            newStatus
          )} ✓`
        );
      } catch (error) {
        console.error(
          'ORDER STATUS ERROR:',
          error
        );

        showToast(
          'error',
          error.message ||
            'Could not update order'
        );
      } finally {
        setStatusSavingId(null);
      }
    };


  // ==========================================================
  // DELETE ONE ORDER
  // ==========================================================

  const handleDeleteOrder = async (order) => {
    const label = order.orderNumber || `#${order.id}`;
    const inProgress = !['delivered', 'cancelled'].includes(order.status);

    if (!window.confirm(
      `Delete order ${label}?` +
      (inProgress ? '\n\nThis order is still in progress — the customer will no longer see it.' : '')
    )) {
      return;
    }

    try {
      await api.deleteOrder(order.id);
      showToast('success', `Order ${label} deleted`);
      await fetchOrders();
    } catch (error) {
      showToast('error', error.message || 'Could not delete order');
    }
  };


  // ==========================================================
  // STATUS FORMAT
  // ==========================================================

  function formatStatus(status) {
    if (!status) return 'Unknown';

    return status
      .replaceAll('_', ' ')
      .replace(/\b\w/g, (char) =>
        char.toUpperCase()
      );
  }


  // ==========================================================
  // ORDER STATUS BUTTONS
  // ==========================================================

  const renderOrderActions = (
    order
  ) => {
    const saving =
      statusSavingId === order.id;

    if (order.status === 'placed') {
      return (
        <button
          disabled={saving}
          onClick={() =>
            handleOrderStatusChange(
              order.id,
              'accepted'
            )
          }
          className="px-4 py-2 rounded-xl bg-black text-white font-bold disabled:opacity-50"
        >
          {saving
            ? 'Accepting...'
            : 'Accept Order'}
        </button>
      );
    }

    // Zuxu: accepted → ready to dispatch (no kitchen steps)
    if (order.orderType === 'zuxu' && order.status === 'accepted') {
      return (
        <button
          disabled={saving}
          onClick={() => handleOrderStatusChange(order.id, 'ready_to_dispatch')}
          className="px-4 py-2 rounded-xl bg-pink-600 text-white font-bold disabled:opacity-50"
        >
          {saving ? 'Updating...' : 'Mark Ready to Dispatch'}
        </button>
      );
    }

    if (order.status === 'ready_to_dispatch') {
      return (
        <button
          disabled={saving}
          onClick={() => handleOrderStatusChange(order.id, 'out_for_delivery')}
          className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold disabled:opacity-50"
        >
          {saving ? 'Updating...' : 'Mark Out for Delivery'}
        </button>
      );
    }

    if (
      order.status === 'accepted'
    ) {
      return (
        <button
          disabled={saving}
          onClick={() =>
            handleOrderStatusChange(
              order.id,
              'preparing'
            )
          }
          className="px-4 py-2 rounded-xl bg-brand-yellow text-black font-bold disabled:opacity-50"
        >
          {saving
            ? 'Updating...'
            : 'Start Preparing'}
        </button>
      );
    }

    if (
      order.status === 'preparing'
    ) {
      return (
        <button
          disabled={saving}
          onClick={() =>
            handleOrderStatusChange(
              order.id,
              'ready'
            )
          }
          className="px-4 py-2 rounded-xl bg-green-500 text-white font-bold disabled:opacity-50"
        >
          {saving
            ? 'Updating...'
            : 'Mark Ready'}
        </button>
      );
    }

 // Pickup: the customer collects it (no delivery step)
 if (order.status === 'ready' && order.deliveryType === 'pickup') {
  return (
    <button
      disabled={saving}
      onClick={() => handleOrderStatusChange(order.id, 'delivered')}
      className="px-4 py-2 rounded-xl bg-purple-600 text-white font-bold disabled:opacity-50"
    >
      {saving ? 'Updating...' : 'Mark Collected'}
    </button>
  );
}

 if (order.status === 'ready') {
  return (
    <button
      disabled={saving}
      onClick={() =>
        handleOrderStatusChange(order.id, 'out_for_delivery')
      }
      className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold disabled:opacity-50"
    >
      {saving ? 'Updating...' : 'Mark Out for Delivery'}
    </button>
  );
}

if (order.status === 'out_for_delivery') {
  return (
    <button
      disabled={saving}
      onClick={() =>
        handleOrderStatusChange(order.id, 'delivered')
      }
      className="px-4 py-2 rounded-xl bg-green-600 text-white font-bold disabled:opacity-50"
    >
      {saving ? 'Updating...' : 'Mark Delivered'}
    </button>
  );
}

if (order.status === 'delivered') {
  return (
    <button
      disabled={saving}
      onClick={() =>
        // Pickup orders go back to "ready" (they never go out for delivery)
        handleOrderStatusChange(order.id, order.deliveryType === 'pickup' ? 'ready' : 'out_for_delivery')
      }
      className="px-4 py-2 rounded-xl bg-orange-500 text-white font-bold disabled:opacity-50"
    >
      {saving ? 'Updating...' : order.deliveryType === 'pickup' ? 'Undo Collected' : 'Undo Delivery'}
    </button>
  );
}

    if (
      order.status === 'cancelled'
    ) {
      return (
        <div className="px-4 py-2 rounded-xl bg-red-100 text-red-600 font-bold">
          Cancelled
        </div>
      );
    }

    return null;
  };


  // ==========================================================
  // ORDER CARD
  // ==========================================================

  const renderOrderCard = (
    order
  ) => {
    return (
      <div
        key={order.id}
        className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5"
      >

        {/* TOP */}

        <div className="flex flex-wrap items-start justify-between gap-4">

          <div>

            <div className="flex items-center gap-2">

              <h3 className="font-black text-lg">
                #{order.id}
              </h3>

              <span className="px-3 py-1 rounded-full bg-gray-100 text-xs font-bold">
                {formatStatus(
                  order.status
                )}
              </span>

              {order.orderType === 'zuxu' && (
                <span className="px-2.5 py-1 rounded-full bg-pink-100 text-pink-700 text-xs font-black">
                  ZUXU{order.isCustom ? ' · CUSTOM' : ''}
                </span>
              )}

            </div>

            {/* When it was ordered */}
            <p className="text-xs font-bold text-gray-600 mt-1">
              🕒 {formatOrderDateTime(order.createdAt)}
            </p>

            {order.estimatedDeliveryDate && (
              <p className="text-xs font-bold text-pink-700 mt-1">
                Deliver by {order.estimatedDeliveryDate}
              </p>
            )}

            <p className="text-sm text-gray-500 mt-1">
              {order.customerName ||
                'Customer'}
            </p>

            {order.customerPhone && (
              <a
                href={`tel:${order.customerPhone}`}
                className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-2.5 py-1 text-xs font-black text-green-700 hover:bg-green-100"
                title="Call customer"
              >
                📞 {order.customerPhone}
              </a>
            )}

          </div>

          <div className="text-right">

            <div className="text-xl font-black">
              ₹{order.total}
            </div>

            {order.deliveryType === 'pickup' ? (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-black text-purple-700">
                🏃 Pickup
              </span>
            ) : (
              <div className="text-xs text-gray-500">
                {order.hostel} • Room{' '}
                {order.roomNumber}
              </div>
            )}

          </div>

        </div>


        {/* ITEMS */}

        <div className="mt-5 space-y-2">

          {order.items?.map(
            (item, index) => (
              <div
                key={`${item.productId || 'item'}-${index}`}
                className="bg-gray-50 rounded-xl px-3 py-2.5"
              >

                <div className="flex items-start justify-between gap-3">

                  <div className="min-w-0">

                    <span className="font-bold">
                      {item.quantity} ×{' '}
                      {item.productName ||
                        item.name ||
                        'Item'}
                    </span>

                    {item.chefName && !order.assignedChefId && (
                      <span className="text-[11px] font-bold text-yellow-700 ml-2">
                        👨‍🍳 {item.chefName}
                      </span>
                    )}

                  </div>

                  <span className="font-bold shrink-0">
                    ₹
                    {Number(
                      item.itemTotal ??
                      Number(item.priceAtOrder ?? item.price ?? 0) * Number(item.quantity || 0)
                    ).toFixed(0)}
                  </span>

                </div>

                {/* Everything the customer picked: size, spice,
                    extras, Zuxu choices, note, photos */}
                <OrderItemDetails item={item} />

              </div>
            )
          )}

        </div>


        {/* DELIVERY */}

        <div className="mt-4 text-sm text-gray-600">

          {order.deliveryType === 'pickup' ? (
            // Pickup: the customer collects it — no hostel / room shown
            <div className="font-bold text-purple-700">
              🏃 Pickup — the customer collects it (call them above)
            </div>
          ) : (
            <>
              <div>
                <strong>Hostel:</strong>{' '}
                {order.hostel}
              </div>

              <div>
                <strong>Room:</strong>{' '}
                {order.roomNumber}
              </div>

              {order.deliveryType && (
                <div>
                  <strong>Delivery:</strong>{' '}
                  {order.deliveryType === 'room_delivery' ? 'Room delivery' : order.deliveryType}
                </div>
              )}
            </>
          )}

          {order.deliveryNotes && (
            <div className="mt-1">
              <strong>Note:</strong>{' '}
              {order.deliveryNotes}
            </div>
          )}

        </div>


        {/* CHEF (food orders): admin picks which chef makes it */}

        {order.orderType !== 'zuxu' && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-2 rounded-2xl bg-yellow-50 border border-yellow-100 px-3 py-2.5">
            <span className="text-xs font-black text-gray-700 flex items-center gap-1.5">
              <ChefHat size={15} /> Chef:
            </span>

            {['delivered', 'cancelled'].includes(order.status) ? (
              <span className="text-xs font-bold text-gray-600">
                {order.assignedChefName
                  ? `${order.assignedChefName} (${order.assignedChefLoginId})`
                  : 'Any chef on duty'}
              </span>
            ) : (
              <select
                value={order.assignedChefId || ''}
                disabled={assigningOrderId === order.id}
                onChange={(event) => handleAssignChef(order, event.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-bold outline-none focus:ring-2 focus:ring-brand-yellow disabled:opacity-50"
              >
                <option value="">Any chef on duty</option>
                {chefs.map((chef) => (
                  <option key={chef.id} value={chef.id}>
                    {chef.full_name} ({chef.login_id}){chef.on_duty_today ? ' · on duty' : ' · off duty'}
                  </option>
                ))}
                {order.assignedChefId && !chefs.some((chef) => String(chef.id) === String(order.assignedChefId)) && (
                  <option value={order.assignedChefId}>
                    {order.assignedChefName || 'Chef'} ({order.assignedChefLoginId || 'disabled'})
                  </option>
                )}
              </select>
            )}

            {!order.assignedChefId && (order.kitchenChefs || []).length > 0 && (
              <span className="text-[11px] font-bold text-yellow-800">
                Kitchen plan: {order.kitchenChefs.map((chef) => chef.name).join(', ')}
              </span>
            )}
          </div>
        )}


        {/* ACTION */}

        <div className="mt-5 pt-4 border-t flex items-center justify-between gap-2">
          {/* Delete this one order */}
          <button
            type="button"
            onClick={() => handleDeleteOrder(order)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50"
            title="Delete this order"
          >
            <Trash2 size={14} /> Delete
          </button>

          {renderOrderActions(
            order
          )}
        </div>

      </div>
    );
  };


  // ==========================================================
  // PRODUCT IMAGE
  // ==========================================================

  const ProductImage = ({
    product,
    size = 'md',
  }) => {
    const sizeClass =
      size === 'sm'
        ? 'w-14 h-14'
        : 'w-20 h-20';

    return (
      <div
        className={`${sizeClass} rounded-2xl overflow-hidden bg-gray-100 flex-shrink-0`}
      >

        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-400">
            <Package size={24} />
          </div>
        )}

      </div>
    );
  };


  // ==========================================================
  // PRODUCT INVENTORY CARD
  // ==========================================================

  const renderNormalProduct = (
    product
  ) => {
    const stock =
      stockDrafts[product.id] ??
      getNormalStock(product);

    const saving =
      savingStockId === product.id;

    return (
      <div
        key={product.id}
        className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4"
      >

        <div className="flex gap-4">

          <ProductImage
            product={product}
          />

          <div className="flex-1 min-w-0">

            <div className="flex items-start justify-between gap-3">

              <div>

                <h3 className="font-black text-lg truncate">
                  {product.name}
                </h3>

                <p className="text-sm text-gray-500">
                  ₹{product.price}
                </p>
                {String(product.categoryId || '').toLowerCase() === 'zuxu' && (
                  <span className="inline-flex mt-1 px-2 py-0.5 rounded-full bg-pink-50 text-pink-700 text-[10px] font-black">
                    ZUXU
                  </span>
                )}

              </div>

              <button
                onClick={() =>
                  handleEditProduct(
                    product
                  )
                }
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-yellow text-black font-bold text-sm"
              >
                <Edit2 size={15} />
                Edit
              </button>

            </div>


            {/* STOCK */}

            <div className="mt-4">

              <div className="flex items-center justify-between mb-2">

                <label className="text-xs font-bold text-gray-500">
                  STOCK
                </label>

                <span
                  className={`text-xs font-black ${
                    Number(stock) <= 0
                      ? 'text-red-600'
                      : Number(stock) <= 5
                      ? 'text-orange-600'
                      : 'text-green-600'
                  }`}
                >
                  {Number(stock) <= 0
                    ? 'OUT OF STOCK'
                    : `${stock} available`}
                </span>

              </div>

              <div className="flex gap-2">

                <input
                  type="number"
                  min="0"
                  value={stock}
                  onChange={(event) =>
                    setStockDrafts(
                      (previous) => ({
                        ...previous,
                        [product.id]:
                          event.target
                            .value,
                      })
                    )
                  }
                  className="flex-1 min-w-0 px-3 py-2.5 border border-gray-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-brand-yellow"
                />

                <button
                  disabled={saving}
                  onClick={() =>
                    handleSaveStock(
                      product
                    )
                  }
                  className="px-4 py-2.5 rounded-xl bg-black text-white font-bold disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : 'Save'}
                </button>

              </div>

            </div>

          </div>

        </div>


        {/* DELETE */}

        <div className="mt-4 pt-3 border-t flex justify-end">

          <button
            disabled={
              deletingProductId ===
              product.id
            }
            onClick={() =>
              handleDeleteProduct(
                product
              )
            }
            className="flex items-center gap-1.5 text-red-500 text-sm font-bold hover:text-red-700 disabled:opacity-50"
          >

            <Trash2 size={15} />

            {deletingProductId ===
            product.id
              ? 'Deleting...'
              : 'Delete'}

          </button>

        </div>

      </div>
    );
  };


  // ==========================================================
  // BHEL PRODUCT CARD
  // ==========================================================

  const renderBhelProduct = (
    product
  ) => {
    const available =
      getBhelAvailableQuantity(
        product,
        currentBhelHalfStock
      );

    return (
      <div
        key={product.id}
        className="bg-gray-50 rounded-2xl p-3 flex items-center gap-3"
      >

        <ProductImage
          product={product}
          size="sm"
        />

        <div className="flex-1 min-w-0">

          <h4 className="font-black truncate">
            {product.name}
          </h4>

          <p className="text-sm text-gray-500">
            ₹{product.price}
          </p>

          <p
            className={`text-xs font-bold ${
              available <= 0
                ? 'text-red-600'
                : available <= 5
                ? 'text-orange-600'
                : 'text-green-600'
            }`}
          >
            {available <= 0
              ? 'Out of Stock'
              : `${available} available`}
          </p>

        </div>

        <button
          onClick={() =>
            handleEditProduct(
              product
            )
          }
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-yellow text-black font-bold text-sm"
        >
          <Edit2 size={15} />
          Edit
        </button>

      </div>
    );
  };


  // ==========================================================
  // HEADER
  // ==========================================================

  return (
    <div className="min-h-screen bg-[#fffdf5] text-gray-900">


      {/* ======================================================
          HEADER
      ====================================================== */}

      {/* Not sticky: the main app header (bell, profile menu) stays on top */}
      <header className="relative bg-white/95 backdrop-blur border-b border-gray-100">

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">

          <div className="flex items-center justify-between gap-4">

            <div className="flex items-center gap-3">

              {onBack && (
                <button
                  onClick={onBack}
                  className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center"
                >
                  <ArrowLeft size={20} />
                </button>
              )}

              <div>

                <div className="flex items-center gap-2">

                  <ChefHat
                    size={22}
                    className="text-brand-yellow"
                  />

                  <h1 className="text-xl sm:text-2xl font-black">
                    Bhook_Lgi Admin
                  </h1>

                </div>

                <p className="text-xs text-gray-500">
                  Orders • Inventory • Business
                </p>

              </div>

            </div>


            <div className="flex items-center gap-2">

              {onSwitchToCustomer && (
                <button
                  onClick={
                    onSwitchToCustomer
                  }
                  className="hidden sm:flex px-3 py-2 rounded-xl bg-gray-100 text-sm font-bold"
                >
                  Customer View
                </button>
              )}

              <button
                onClick={
                  handleRefresh
                }
                disabled={refreshing}
                className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center disabled:opacity-50"
              >
                <RefreshCw
                  size={18}
                  className={
                    refreshing
                      ? 'animate-spin'
                      : ''
                  }
                />
              </button>

            </div>

          </div>


          {/* ==================================================
              TABS
          ================================================== */}

          <div className="flex gap-2 mt-5 overflow-x-auto pb-1">

            {/* ORDERS */}

            <button
              onClick={() =>
                setActiveTab('orders')
              }
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
                activeTab === 'orders'
                  ? 'bg-black text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >

              <ShoppingBag size={17} />

              Orders

              {activeOrders.length > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-xs ${
                    activeTab === 'orders'
                      ? 'bg-white text-black'
                      : 'bg-black text-white'
                  }`}
                >
                  {activeOrders.length}
                </span>
              )}

            </button>


            {/* INVENTORY */}

            <button
              onClick={() =>
                setActiveTab('inventory')
              }
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
                activeTab === 'inventory'
                  ? 'bg-black text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >

              <Package size={17} />

              Inventory

            </button>


            {/* ZUXU PRODUCTS */}
            <button
              onClick={() => setActiveTab('zuxu')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
                activeTab === 'zuxu'
                  ? 'bg-black text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              <Package size={17} />
              Zuxu Products
              {zuxuProducts.length > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-xs ${
                  activeTab === 'zuxu' ? 'bg-white text-black' : 'bg-black text-white'
                }`}>
                  {zuxuProducts.length}
                </span>
              )}
            </button>


            {/* TODAY'S BUSINESS */}

            <button
              onClick={() =>
                setActiveTab('business')
              }
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
                activeTab === 'business'
                  ? 'bg-black text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >

              <ShoppingBag size={17} />

              Today's Business

            </button>

            <button
  onClick={() => setActiveTab('banners')}
  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
    activeTab === 'banners'
      ? 'bg-black text-white'
      : 'bg-gray-100 text-gray-600'
  }`}
>
  <ImagePlus size={17} />
  Homepage Slides
</button>

            {/* ZUXU CUSTOM ORDERS */}
            <button
              onClick={() => setActiveTab('zuxu-custom')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
                activeTab === 'zuxu-custom'
                  ? 'bg-black text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              <ImagePlus size={17} />
              Zuxu Custom Orders
            </button>

            {/* DELIVERY & PACKING CHARGES */}
            <button
              onClick={() => setActiveTab('charges')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
                activeTab === 'charges'
                  ? 'bg-black text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              <Package size={17} />
              Delivery & Packing
            </button>

            {/* EMAIL FOR PASSWORD RESET */}
            <button
              onClick={() => setActiveTab('email')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
                activeTab === 'email'
                  ? 'bg-black text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              <Mail size={17} />
              Email
            </button>

            {/* KITCHEN PLAN: which chef makes what, chefs who deliver */}
            <button
              onClick={() => setActiveTab('kitchen')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
                activeTab === 'kitchen'
                  ? 'bg-black text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              <ChefHat size={17} />
              Kitchen Plan
            </button>

            {/* STAFF: duty, applications, logins */}
            <button
              onClick={() => setActiveTab('staff')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
                activeTab === 'staff'
                  ? 'bg-black text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              <ChefHat size={17} />
              Staff
            </button>

            {/* USERS: signed-in customers, block / terminate */}
            <button
              onClick={() => setActiveTab('users')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap ${
                activeTab === 'users'
                  ? 'bg-black text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              <Users size={17} />
              Users
            </button>

            

          </div>

        </div>

      </header>


      {/* ======================================================
          MAIN
      ====================================================== */}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">


        {/* ====================================================
            ORDERS TAB
        ==================================================== */}

        {activeTab === 'orders' && (
          <div className="space-y-6">

            {/* CLEAR / DELETE ORDER HISTORY */}
            <OrderHistoryControls orders={orders} onDone={fetchOrders} />


            {/* ORDER PIPELINE: tap a box to see only those orders.
                To accept → Preparing → Ready → On the way → Completed */}

            <OrderStatusTabs
              orders={orders}
              value={orderFilter}
              onChange={setOrderFilter}
            />


            {/* ORDERS IN THE CHOSEN STEP */}

            <div>

              <div className="flex flex-wrap items-end justify-between gap-2 mb-4">

                <div>

                  <h2 className="text-xl font-black">
                    {orderFilter === 'active'
                      ? 'All active orders'
                      : orderFilter === 'all'
                      ? 'Every order'
                      : ORDER_BUCKETS[orderFilter]?.label}
                    <span className="ml-2 text-base font-bold text-gray-400">
                      {shownOrders.length}
                    </span>
                  </h2>

                  <p className="text-sm text-gray-500">
                    {['completed', 'cancelled', 'all'].includes(orderFilter)
                      ? 'Newest first.'
                      : 'Oldest first — serve these in this order.'}
                  </p>

                </div>

              </div>


{shownOrders.length === 0 ? (

  <div className="bg-white rounded-3xl border p-10 text-center">

    <ShoppingBag
      size={42}
      className="mx-auto text-gray-300"
    />

    <h3 className="font-black text-lg mt-3">
      {orders.length === 0 ? 'No orders yet' : 'Nothing here'}
    </h3>

    <p className="text-sm text-gray-500 mt-1">
      {orders.length === 0
        ? 'New customer orders will appear here.'
        : 'No orders in this step right now. Tap another box above.'}
    </p>

  </div>

) : (

  <div className="grid gap-4 xl:grid-cols-2">

    {shownOrders.map(renderOrderCard)}

  </div>

)}

            </div>

          </div>
        )}


        {/* ====================================================
            INVENTORY TAB
        ==================================================== */}

        {activeTab === 'inventory' && (
          <div className="space-y-6">

            {/* KITCHEN OPEN / CLOSED (Bhook_Lgi only — not Zuxu) */}
            <KitchenStatusCard />


            {/* WHICH PRODUCTS CUSTOMERS SEE FIRST */}
            <MenuOrderManager
              products={menuProducts}
              showToast={showToast}
              onSaved={(updatedProducts) => {
                if (Array.isArray(updatedProducts)) {
                  setProducts(updatedProducts);
                }
              }}
            />


            {/* INVENTORY HEADER */}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">

              <div>

                <h2 className="text-2xl font-black">
                  Inventory
                </h2>

                <p className="text-sm text-gray-500">
                  Manage prices, images and stock
                </p>

              </div>

              <button
                onClick={() =>
                  setShowAddProduct(
                    true
                  )
                }
                className="flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-brand-yellow text-black font-black"
              >

                <Plus size={19} />

                Add Product

              </button>

            </div>


            {/* BHEL */}

            {bhelProducts.length > 0 && (
              <section>

                <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5">

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">

                    <div>

                      <h3 className="text-xl font-black">
                        Bhel Shared Stock
                      </h3>

                      <p className="text-sm text-gray-500 mt-1">
                        1 Shared = 1 Full Bhel OR 2 Half Bhel
                      </p>

                    </div>


                    <div className="text-left sm:text-right">

                      <p className="text-3xl font-black">
                        {currentBhelHalfStock}
                      </p>

                      <p className="text-xs text-gray-500 font-bold">
                        SHARED BHEL
                      </p>

                    </div>

                  </div>


                  {/* SHARED QUANTITY */}

                  <div className="mt-5 p-4 bg-gray-50 rounded-2xl">

                    <div className="flex flex-col sm:flex-row gap-3">

                      <div className="flex-1">

                        <label className="text-xs font-bold text-gray-500 block mb-2">
                          SHARED BHEL STOCK
                        </label>

                        <input
                          type="number"
                          min="0"
                          value={
                            currentBhelHalfStock
                          }
                          onChange={(event) =>
                            setBhelHalfDraft(
                              Math.max(
                                0,
                                Number(
                                  event
                                    .target
                                    .value
                                )
                              )
                            )
                          }
                          className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white font-black outline-none focus:ring-2 focus:ring-brand-yellow"
                        />

                      </div>


                      <button
                        onClick={
                          handleSaveBhelStock
                        }
                        disabled={
                          savingBhelStock
                        }
                        className="sm:self-end px-6 py-3 rounded-xl bg-black text-white font-black disabled:opacity-50"
                      >

                        {savingBhelStock
                          ? 'Saving...'
                          : 'Save Quantity'}

                      </button>

                    </div>


                    <div className="grid grid-cols-2 gap-3 mt-4">

                      {bhelProducts.map(
                        (product) => (
                          <div
                            key={
                              product.id
                            }
                            className="bg-white rounded-xl p-3 border"
                          >

                            <p className="text-xs text-gray-500 font-bold">
                              {product.name}
                            </p>

                            <p className="text-xl font-black">
                              {getBhelAvailableQuantity(
                                product,
                                currentBhelHalfStock
                              )}
                            </p>

                            <p className="text-xs text-gray-400">
                              available
                            </p>

                          </div>
                        )
                      )}

                    </div>

                  </div>


                  {/* BHEL PRODUCTS */}

                  <div className="mt-5">

                    <div className="flex items-center justify-between mb-3">

                      <h4 className="font-black">
                        Bhel Products
                      </h4>

                      <span className="text-xs text-gray-500">
                        Edit price / image
                      </span>

                    </div>

                    <div className="space-y-3">

                      {bhelProducts.map(
                        renderBhelProduct
                      )}

                    </div>

                  </div>

                </div>

              </section>
            )}


            {/* OTHER PRODUCTS */}

            <section>

              <div className="flex items-center justify-between mb-4">

                <div>

                  <h3 className="text-xl font-black">
                    Other Products
                  </h3>

                  <p className="text-sm text-gray-500">
                    Price, image and stock management
                  </p>

                </div>

                <div className="text-sm font-bold text-gray-500">
                  {normalProducts.length}{' '}
                  products
                </div>

              </div>


              {loadingProducts ? (

                <div className="bg-white rounded-3xl border p-10 text-center">
                  Loading products...
                </div>

              ) : normalProducts.length === 0 ? (

                <div className="bg-white rounded-3xl border p-10 text-center">

                  <Package
                    size={40}
                    className="mx-auto text-gray-300"
                  />

                  <p className="font-bold mt-3">
                    No products found
                  </p>

                </div>

              ) : (

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                  {normalProducts.map(
                    renderNormalProduct
                  )}

                </div>

              )}

            </section>

          </div>
        )}


        {/* ====================================================
            TODAY'S BUSINESS TAB
        ==================================================== */}

        {/* ====================================================
            ZUXU PRODUCTS TAB
        ==================================================== */}
        {activeTab === 'zuxu' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black">Zuxu Products</h2>
                <p className="text-sm text-gray-500">
                  Manage Zuxu gifts, crochet items, jewellery, prices, images and stock.
                </p>
              </div>
              <button
                onClick={() => {
                  setNewProduct({
                    name: '',
                    price: '',
                    storeId: 'store-zuxu',
                    categoryId: 'zuxu',
                    description: '',
                    imageUrl: '',
                    images: [],
                    isCooked: false,
                    allowsSpiceCustomization: false,
                    isAvailable: true,
                  });
                  setShowAddProduct(true);
                }}
                className="flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-brand-yellow text-black font-black"
              >
                <Plus size={19} /> Add Zuxu Product
              </button>
            </div>

            {loadingProducts ? (
              <div className="bg-white rounded-3xl border p-10 text-center">
                Loading Zuxu products...
              </div>
            ) : zuxuProducts.length === 0 ? (
              <div className="bg-white rounded-3xl border p-10 text-center">
                <Package size={40} className="mx-auto text-gray-300" />
                <p className="font-bold mt-3">No Zuxu products found</p>
                <p className="text-sm text-gray-500 mt-1">
                  Add your first Zuxu product using the button above.
                </p>
              </div>
            ) : (
              <>
                <div className="text-sm font-bold text-gray-500">
                  {zuxuProducts.length} Zuxu product{zuxuProducts.length === 1 ? '' : 's'}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {zuxuProducts.map(renderNormalProduct)}
                </div>
              </>
            )}
          </div>
        )}


        {activeTab === 'business' && (
          <div className="space-y-6">


            {/* HEADER */}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">

              <div>

                <h2 className="text-2xl font-black">
                  Today's Business
                </h2>

                <p className="text-sm text-gray-500">
                  {new Date().toLocaleDateString(
                    'en-IN',
                    {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    }
                  )}

             

                  
                </p>

              </div>


              <div className="text-sm font-bold text-gray-500">
                {todayOrders.length} total orders today
              </div>

            </div>

            

            


            {/* ==================================================
                MAIN BUSINESS STATS
            ================================================== */}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">


              {/* TOTAL ORDERS */}

              <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5">

                <p className="text-xs font-black text-gray-500">
                  TOTAL ORDERS
                </p>

                <p className="text-3xl font-black mt-2">
                  {todayOrders.length}
                </p>

                <p className="text-xs text-gray-400 mt-1">
                  All orders placed today
                </p>

              </div>


              {/* REVENUE */}

              <div className="bg-green-50 rounded-3xl border border-green-100 p-5">

                <p className="text-xs font-black text-green-700">
                  TOTAL REVENUE
                </p>

                <p className="text-3xl font-black mt-2 text-green-700">
                  ₹{todayRevenue.toFixed(0)}
                </p>

                <p className="text-xs text-green-600 mt-1">
                  Excluding cancelled orders
                </p>

              </div>


              {/* ITEMS SOLD */}

              <div className="bg-blue-50 rounded-3xl border border-blue-100 p-5">

                <p className="text-xs font-black text-blue-700">
                  ITEMS SOLD
                </p>

                <p className="text-3xl font-black mt-2 text-blue-700">
                  {todayItemsSold}
                </p>

                <p className="text-xs text-blue-600 mt-1">
                  Total quantity sold
                </p>

              </div>


              {/* AVERAGE ORDER */}

              <div className="bg-brand-yellow rounded-3xl border border-yellow-300 p-5">

                <p className="text-xs font-black text-black/60">
                  AVERAGE ORDER
                </p>

                <p className="text-3xl font-black mt-2">
                  ₹{todayAverageOrder.toFixed(0)}
                </p>

                <p className="text-xs text-black/60 mt-1">
                  Per valid order
                </p>

              </div>

            </div>

            {/* ==================================================
                ORDER STATUS BREAKDOWN
            ================================================== */}

            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5">

              <div className="mb-5">

                <h3 className="text-xl font-black">
                  Today's Order Status
                </h3>

                <p className="text-sm text-gray-500">
                  Exact status breakdown of today's orders
                </p>

              </div>


              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">


                {/* ACTIVE */}

                <div className="rounded-2xl bg-yellow-50 p-4">

                  <p className="text-xs font-black text-yellow-700">
                    ACTIVE
                  </p>

                  <p className="text-2xl font-black mt-1">
                    {todayActiveOrders}
                  </p>

                </div>


                {/* DELIVERED */}

                <div className="rounded-2xl bg-green-50 p-4">

                  <p className="text-xs font-black text-green-700">
                    DELIVERED
                  </p>

                  <p className="text-2xl font-black mt-1 text-green-700">
                    {todayDeliveredOrders}
                  </p>

                </div>


                {/* CANCELLED */}

                <div className="rounded-2xl bg-red-50 p-4">

                  <p className="text-xs font-black text-red-700">
                    CANCELLED
                  </p>

                  <p className="text-2xl font-black mt-1 text-red-700">
                    {todayCancelledOrders}
                  </p>

                </div>


                {/* DELIVERY FEES */}

                <div className="rounded-2xl bg-purple-50 p-4">

                  <p className="text-xs font-black text-purple-700">
                    DELIVERY FEES
                  </p>

                  <p className="text-2xl font-black mt-1 text-purple-700">
                    ₹{todayDeliveryFees.toFixed(0)}
                  </p>

                </div>


                {/* VALID ORDERS */}

                <div className="rounded-2xl bg-gray-50 p-4">

                  <p className="text-xs font-black text-gray-500">
                    VALID ORDERS
                  </p>

                  <p className="text-2xl font-black mt-1">
                    {validTodayOrders.length}
                  </p>

                </div>

              </div>

            </div>


            {/* ==================================================
                TODAY'S ORDERS
            ================================================== */}

            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5">

              <div className="flex items-center justify-between mb-5">

                <div>

                  <h3 className="text-xl font-black">
                    Today's Orders
                  </h3>

                  <p className="text-sm text-gray-500">
                    Complete order history for today
                  </p>

                </div>

                <div className="text-sm font-black">
                  {todayOrders.length}
                </div>

              </div>


              {todayOrders.length === 0 ? (

                <div className="py-10 text-center">

                  <ShoppingBag
                    size={42}
                    className="mx-auto text-gray-300"
                  />

                  <h4 className="font-black text-lg mt-3">
                    No orders today
                  </h4>

                  <p className="text-sm text-gray-500 mt-1">
                    Today's orders will appear here.
                  </p>

                </div>

              ) : (

                <div className="space-y-4">

                  {todayOrders
                    .slice()
                    .reverse()
                    .map(renderOrderCard)}

                </div>

              )}

            </div>

          </div>
                )}

      

        {/* HOMEPAGE SLIDES TAB */}
        {activeTab === 'banners' && (
          <div className="space-y-10">
            {/* Seasonal look: Indian winter (snowman, chai, snow) */}
            <WinterThemeCard />
            <BannerManager />
            {/* Round food photos under the search bar */}
            <CategoryCirclesManager />
            {/* Zuxu ad shown above the customer's order tracking */}
            <TrackingAdManager />
          </div>
        )}

        {/* ZUXU CUSTOM ORDERS TAB */}
        {activeTab === 'zuxu-custom' && (
          <ZuxuCustomRequests />
        )}

        {/* DELIVERY & PACKING TAB */}
        {activeTab === 'charges' && (
          <ChargesSettings />
        )}

        {/* EMAIL (forgot-password codes) TAB */}
        {activeTab === 'email' && (
          <EmailSettings />
        )}

        {/* STAFF TAB */}
        {activeTab === 'staff' && (
          <StaffManager />
        )}

        {/* KITCHEN PLAN TAB */}
        {activeTab === 'kitchen' && (
          <KitchenPlan
            products={menuProducts}
            showToast={showToast}
            onSaved={(updatedProducts) => {
              if (Array.isArray(updatedProducts)) {
                setProducts(updatedProducts);
              }
            }}
          />
        )}

        {/* USERS TAB */}
        {activeTab === 'users' && (
          <UsersManager />
        )}

      </main>

      


      {/* ======================================================
          TOAST
      ====================================================== */}

      {toast && (
        <div
          className={`fixed top-5 right-5 z-[200] max-w-sm px-5 py-4 rounded-2xl shadow-2xl flex items-center gap-3 ${
            toast.type === 'success'
              ? 'bg-green-600 text-white'
              : 'bg-red-600 text-white'
          }`}
        >

          {toast.type === 'success' ? (
            <CheckCircle2
              size={20}
              className="flex-shrink-0"
            />
          ) : (
            <AlertCircle
              size={20}
              className="flex-shrink-0"
            />
          )}

          <span className="font-bold text-sm">
            {toast.message}
          </span>

          <button
            onClick={() =>
              setToast(null)
            }
            className="ml-auto opacity-80 hover:opacity-100"
          >
            <X size={18} />
          </button>

        </div>
      )}


      {/* ======================================================
          EDIT PRODUCT MODAL
      ====================================================== */}

      {editingProduct && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">

          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-3xl shadow-2xl">

            {/* HEADER */}

            <div className="sticky top-0 z-10 bg-white border-b p-5 flex items-center justify-between">

              <div>

                <h2 className="text-xl font-black">
                  Edit Product
                </h2>

                <p className="text-xs text-gray-500 mt-1">
                  Price, image and product details
                </p>

              </div>

              <button
                onClick={() =>
                  setEditingProduct(
                    null
                  )
                }
                className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center"
              >
                <X size={19} />
              </button>

            </div>


            <div className="p-5 space-y-5">


              {/* IMAGE PREVIEW */}

              <div className="flex justify-center">

                <div className="relative">

                  <div className="w-44 h-44 rounded-3xl overflow-hidden bg-gray-100 border">

                    {editForm.imageUrl ? (
                      <img
                        src={
                          editForm.imageUrl
                        }
                        alt={
                          editForm.name
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-400">
                        <ImagePlus
                          size={42}
                        />
                      </div>
                    )}

                  </div>


                  {editImageLoading && (
                    <div className="absolute inset-0 rounded-3xl bg-black/60 text-white flex items-center justify-center font-bold">
                      Processing...
                    </div>
                  )}

                </div>

              </div>


              {(editForm.images || []).length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                  {(editForm.images || []).map((image, index) => (
                    <div key={`${index}-${image.slice(0, 20)}`} className="relative">
                      <img src={image} alt={`Product image ${index + 1}`} className="w-full h-24 object-cover rounded-xl border" />
                      <button type="button" onClick={() => handleRemoveEditImage(index)} className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full p-1">
                        <X size={14} />
                      </button>
                      {index === 0 && <span className="absolute bottom-1 left-1 bg-black/70 text-white text-[10px] px-2 py-1 rounded">Main</span>}
                    </div>
                  ))}
                </div>
              )}

              {/* GALLERY BUTTON */}

              <label className="block cursor-pointer">

                <div className="border-2 border-dashed border-gray-300 rounded-2xl p-5 text-center hover:border-brand-yellow transition">

                  <Upload
                    size={25}
                    className="mx-auto mb-2"
                  />

                  <p className="font-black">
                    Choose Image from Gallery
                  </p>

                  <p className="text-xs text-gray-500 mt-1">
                    Image will be automatically compressed
                  </p>

                </div>

                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleEditImageChange}
                />

              </label>


              {/* IMAGE URL */}

              <div>

                <label className="block text-sm font-black mb-2">
                  Image URL
                </label>

                <input
                  type="text"
                  value={
                    editForm.imageUrl
                  }
                  onChange={(event) =>
                    setEditForm(
                      (previous) => ({
                        ...previous,
                        imageUrl: event.target.value,
                        images: event.target.value ? [event.target.value, ...(previous.images || []).slice(1, 5)] : (previous.images || []).slice(1, 5),
                      })
                    )
                  }
                  placeholder="https://..."
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-brand-yellow"
                />

              </div>


              {/* NAME */}

              <div>

                <label className="block text-sm font-black mb-2">
                  Product Name
                </label>

                <input
                  type="text"
                  value={
                    editForm.name
                  }
                  onChange={(event) =>
                    setEditForm(
                      (previous) => ({
                        ...previous,
                        name:
                          event.target
                            .value,
                      })
                    )
                  }
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-brand-yellow"
                />

              </div>


              {/* PRICE */}

              <div>

                <label className="block text-sm font-black mb-2">
                  Price
                </label>

                <div className="relative">

                  <span className="absolute left-4 top-3.5 font-black">
                    ₹
                  </span>

                  <input
                    type="number"
                    min="0"
                    value={
                      editForm.price
                    }
                    onChange={(event) =>
                      setEditForm(
                        (previous) => ({
                          ...previous,
                          price:
                            event.target
                              .value,
                        })
                      )
                    }
                    className="w-full pl-9 pr-4 py-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-brand-yellow"
                  />

                </div>

              </div>


              {/* ESTIMATED TIME (shown to the customer after accepting) */}

              {editingProduct?.categoryId !== 'zuxu' && (
                <div>
                  <label className="block text-sm font-black mb-2">
                    Estimated time (minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="600"
                    value={editForm.prepTimeMinutes || ''}
                    onChange={(event) =>
                      setEditForm((previous) => ({ ...previous, prepTimeMinutes: event.target.value }))
                    }
                    placeholder="e.g. 20"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-brand-yellow"
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    From "order accepted" to delivered. Customers see this after the kitchen accepts.
                    For several items, the longest time is shown.
                  </p>
                </div>
              )}


              {/* SIZES & EXTRAS PRICES */}

              {editingProduct?.categoryId !== 'zuxu' && (
                <PriceOptionsEditor
                  value={editForm.priceOptions}
                  onChange={(priceOptions) =>
                    setEditForm((previous) => ({
                      ...previous,
                      priceOptions,
                    }))
                  }
                />
              )}

              {/* WHICH HOSTELS CAN ORDER IT (Bhook_Lgi only) */}
              {editingProduct?.categoryId !== 'zuxu' && (
                <HostelAvailabilityPicker
                  value={editForm.availableHostels || []}
                  onChange={(availableHostels) =>
                    setEditForm((previous) => ({
                      ...previous,
                      availableHostels,
                    }))
                  }
                />
              )}


              {/* DESCRIPTION */}

              <div>

                <label className="block text-sm font-black mb-2">
                  Description
                </label>

                <textarea
                  value={
                    editForm.description
                  }
                  onChange={(event) =>
                    setEditForm(
                      (previous) => ({
                        ...previous,
                        description:
                          event.target
                            .value,
                      })
                    )
                  }
                  rows={3}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-brand-yellow resize-none"
                />

              </div>


              {/* AVAILABILITY */}

              <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-2xl cursor-pointer">

                <input
                  type="checkbox"
                  checked={
                    editForm.isAvailable
                  }
                  onChange={(event) =>
                    setEditForm(
                      (previous) => ({
                        ...previous,
                        isAvailable:
                          event.target
                            .checked,
                      })
                    )
                  }
                  className="w-5 h-5"
                />

                <div>

                  <p className="font-black">
                    Product Available
                  </p>

                  <p className="text-xs text-gray-500">
                    Customers can order this product
                  </p>

                </div>

              </label>


              {/* SAVE */}

              <button
                onClick={
                  handleSaveProductEdit
                }
                disabled={
                  editSaving ||
                  editImageLoading
                }
                className="w-full py-4 rounded-2xl bg-brand-yellow text-black font-black text-lg disabled:opacity-50 flex items-center justify-center gap-2"
              >

                {editSaving ? (
                  <>
                    <RefreshCw
                      size={20}
                      className="animate-spin"
                    />

                    Saving...
                  </>
                ) : (
                  <>
                    <Check size={20} />

                    Save Changes
                  </>
                )}

              </button>

            </div>

          </div>

        </div>
      )}


      {/* ======================================================
          ADD PRODUCT MODAL
      ====================================================== */}

      {showAddProduct && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">

          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-3xl shadow-2xl">

            {/* HEADER */}

            <div className="sticky top-0 z-10 bg-white border-b p-5 flex items-center justify-between">

              <div>

                <h2 className="text-xl font-black">
                  {newProduct.categoryId === 'zuxu' ? 'Add Zuxu Product' : 'Add Product'}
                </h2>

                <p className="text-xs text-gray-500 mt-1">
                  {newProduct.categoryId === 'zuxu'
                    ? 'Add a gift or handmade item to the Zuxu store'
                    : 'Add a new item to Bhook_Lgi'}
                </p>

              </div>

              <button
                onClick={() =>
                  setShowAddProduct(
                    false
                  )
                }
                className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center"
              >
                <X size={19} />
              </button>

            </div>


            <div className="p-5 space-y-5">


              {/* IMAGE PREVIEW */}

              <div className="flex justify-center">

                <div className="w-36 h-36 rounded-3xl overflow-hidden bg-gray-100 border">

                  {newProduct.imageUrl ? (
                    <img
                      src={
                        newProduct.imageUrl
                      }
                      alt="Preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">

                      <ImagePlus
                        size={32}
                      />

                      <span className="text-xs mt-2">
                        No image
                      </span>

                    </div>
                  )}

                </div>

              </div>


              {(newProduct.images || []).length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                  {(newProduct.images || []).map((image, index) => (
                    <div key={`${index}-${image.slice(0, 20)}`} className="relative">
                      <img src={image} alt={`Product image ${index + 1}`} className="w-full h-24 object-cover rounded-xl border" />
                      <button type="button" onClick={() => handleRemoveNewImage(index)} className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full p-1">
                        <X size={14} />
                      </button>
                      {index === 0 && <span className="absolute bottom-1 left-1 bg-black/70 text-white text-[10px] px-2 py-1 rounded">Main</span>}
                    </div>
                  ))}
                </div>
              )}

              {/* GALLERY */}

              <label className="block cursor-pointer">

                <div className="border-2 border-dashed border-gray-300 rounded-2xl p-4 text-center">

                  {newImageLoading ? (
                    <p className="font-bold">
                      Processing image...
                    </p>
                  ) : (
                    <>

                      <Upload
                        size={23}
                        className="mx-auto mb-2"
                      />

                      <p className="font-black">
                        Upload from Gallery
                      </p>

                      <p className="text-xs text-gray-500 mt-1">
                        Automatically compressed
                      </p>

                    </>
                  )}

                </div>

                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleNewImageChange}
                />

              </label>


              {/* IMAGE URL */}

              <div>

                <label className="block text-sm font-black mb-2">
                  Image URL
                </label>

                <input
                  type="text"
                  value={
                    newProduct.imageUrl
                  }
                  onChange={(event) =>
                    setNewProduct(
                      (previous) => ({
                        ...previous,
                        imageUrl: event.target.value,
                        images: event.target.value ? [event.target.value, ...(previous.images || []).slice(1, 5)] : (previous.images || []).slice(1, 5),
                      })
                    )
                  }
                  placeholder="Optional image URL"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-brand-yellow"
                />

              </div>


              {/* NAME */}

              <div>

                <label className="block text-sm font-black mb-2">
                  Product Name
                </label>

                <input
                  type="text"
                  value={
                    newProduct.name
                  }
                  onChange={(event) =>
                    setNewProduct(
                      (previous) => ({
                        ...previous,
                        name:
                          event.target
                            .value,
                      })
                    )
                  }
                  placeholder="e.g. Cheese Maggi"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-brand-yellow"
                />

              </div>


              {/* PRICE */}

              <div>

                <label className="block text-sm font-black mb-2">
                  Price
                </label>

                <div className="relative">

                  <span className="absolute left-4 top-3.5 font-black">
                    ₹
                  </span>

                  <input
                    type="number"
                    min="0"
                    value={
                      newProduct.price
                    }
                    onChange={(event) =>
                      setNewProduct(
                        (previous) => ({
                          ...previous,
                          price:
                            event.target
                              .value,
                        })
                      )
                    }
                    placeholder="65"
                    className="w-full pl-9 pr-4 py-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-brand-yellow"
                  />

                </div>

              </div>


              {/* ESTIMATED TIME (shown to the customer after accepting) */}

              {newProduct.categoryId !== 'zuxu' && (
                <div>
                  <label className="block text-sm font-black mb-2">
                    Estimated time (minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="600"
                    value={newProduct.prepTimeMinutes || ''}
                    onChange={(event) =>
                      setNewProduct((previous) => ({ ...previous, prepTimeMinutes: event.target.value }))
                    }
                    placeholder="e.g. 20"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-brand-yellow"
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    From "order accepted" to delivered. Customers see this after the kitchen accepts.
                  </p>
                </div>
              )}


              {/* SIZES & EXTRAS PRICES */}

              {newProduct.categoryId !== 'zuxu' && (
                <PriceOptionsEditor
                  value={newProduct.priceOptions || EMPTY_PRICE_OPTIONS}
                  onChange={(priceOptions) =>
                    setNewProduct((previous) => ({
                      ...previous,
                      priceOptions,
                    }))
                  }
                />
              )}

              {/* WHICH HOSTELS CAN ORDER IT (Bhook_Lgi only) */}
              {newProduct.categoryId !== 'zuxu' && (
                <HostelAvailabilityPicker
                  value={newProduct.availableHostels || []}
                  onChange={(availableHostels) =>
                    setNewProduct((previous) => ({
                      ...previous,
                      availableHostels,
                    }))
                  }
                />
              )}


              {/* CATEGORY */}

              <div>

                <label className="block text-sm font-black mb-2">
                  Category
                </label>

                <select
                  value={
                    newProduct.categoryId
                  }
                  onChange={(event) =>
                    setNewProduct(
                      (previous) => ({
                        ...previous,
                        categoryId:
                          event.target
                            .value,
                      })
                    )
                  }
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white outline-none focus:ring-2 focus:ring-brand-yellow"
                >

                  <option value="snacks">
                    Snacks
                  </option>

                  <option value="bhel">
                    Bhel
                  </option>

                  {/* "maggie" = the Maggie circle on the customer menu */}
                  <option value="maggie">
                    Maggie
                  </option>

                  <option value="chaat">
                    Chaat
                  </option>

                  <option value="cooked">
                    Cooked
                  </option>

                  <option value="uncooked">
                    Uncooked
                  </option>

                  <option value="momos">
                    Momos
                  </option>

                  <option value="zuxu">
                    Zuxu Products
                  </option>

                </select>

              </div>


              {/* DESCRIPTION */}

              <div>

                <label className="block text-sm font-black mb-2">
                  Description
                </label>

                <textarea
                  value={
                    newProduct.description
                  }
                  onChange={(event) =>
                    setNewProduct(
                      (previous) => ({
                        ...previous,
                        description:
                          event.target
                            .value,
                      })
                    )
                  }
                  rows={3}
                  placeholder="Short product description"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-brand-yellow resize-none"
                />

              </div>


              {/* OPTIONS */}

              <div className="space-y-3">

                <label className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl cursor-pointer">

                  <input
                    type="checkbox"
                    checked={
                      newProduct.isCooked
                    }
                    onChange={(event) =>
                      setNewProduct(
                        (previous) => ({
                          ...previous,
                          isCooked:
                            event.target
                              .checked,
                        })
                      )
                    }
                    className="w-5 h-5"
                  />

                  <span className="font-bold">
                    Cooked product
                  </span>

                </label>


                <label className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl cursor-pointer">

                  <input
                    type="checkbox"
                    checked={
                      newProduct.allowsSpiceCustomization
                    }
                    onChange={(event) =>
                      setNewProduct(
                        (previous) => ({
                          ...previous,
                          allowsSpiceCustomization:
                            event.target
                              .checked,
                        })
                      )
                    }
                    className="w-5 h-5"
                  />

                  <span className="font-bold">
                    Allow spice customization
                  </span>

                </label>


                <label className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl cursor-pointer">

                  <input
                    type="checkbox"
                    checked={
                      newProduct.isAvailable
                    }
                    onChange={(event) =>
                      setNewProduct(
                        (previous) => ({
                          ...previous,
                          isAvailable:
                            event.target
                              .checked,
                        })
                      )
                    }
                    className="w-5 h-5"
                  />

                  <span className="font-bold">
                    Product available
                  </span>

                </label>

              </div>


              {/* CREATE */}

              <button
                onClick={
                  handleCreateProduct
                }
                disabled={
                  creatingProduct ||
                  newImageLoading
                }
                className="w-full py-4 rounded-2xl bg-brand-yellow text-black font-black text-lg disabled:opacity-50"
              >

                {creatingProduct
                  ? 'Creating...'
                  : newProduct.categoryId === 'zuxu'
                    ? 'Add Zuxu Product'
                    : 'Create Product'}

              </button>

            </div>

          </div>

        </div>
      )}

    </div>
  );
}